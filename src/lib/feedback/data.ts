import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, PlanFeedback } from "@/lib/database.types";
import { answersSchema, resolveSettings, type FeedbackSettings, type StoredAnswers } from "./core";

type Db = SupabaseClient<Database>;

/** Tabela/coluna ainda não existe (migração 004 não aplicada): o módulo fica escondido. */
export function isMissingRelation(error: { code?: string } | null | undefined) {
  return ["PGRST205", "42P01", "PGRST204", "42703"].includes(error?.code ?? "");
}

/** Configurações do módulo de um professor (padrões se nunca configurou). null = módulo não instalado. */
export async function getFeedbackSettings(db: Db, trainerId: string | null): Promise<FeedbackSettings | null> {
  if (!trainerId) return resolveSettings(null);
  const { data, error } = await db.from("trainer_settings").select("*").eq("trainer_id", trainerId).maybeSingle();
  if (error) return isMissingRelation(error) ? null : resolveSettings(null);
  return resolveSettings(data);
}

export type PlanExercise = { id: string; name: string; session: string };

/** Ficha com a lista de exercícios (sem repetição), para o formulário e para o professor. */
export async function getPlanWithExercises(db: Db, planId: string) {
  const { data: plan } = await db
    .from("workout_plans")
    .select(
      "id, name, student_id, trainer_id, start_date, end_date, is_active, previous_plan_id, sessions:workout_sessions(id, name, position, items:session_exercises(exercise_id, position, exercise:exercises(name)))",
    )
    .eq("id", planId)
    .maybeSingle();
  if (!plan) return null;
  const exercises: PlanExercise[] = [];
  const seen = new Set<string>();
  for (const s of [...plan.sessions].sort((a, b) => a.position - b.position)) {
    for (const it of [...s.items].sort((a, b) => a.position - b.position)) {
      if (seen.has(it.exercise_id)) continue;
      seen.add(it.exercise_id);
      exercises.push({ id: it.exercise_id, name: it.exercise?.name ?? "Exercício", session: s.name });
    }
  }
  return { plan, exercises, sessionCount: plan.sessions.length };
}

/** Respostas gravadas, validadas (dados antigos/estranhos viram respostas vazias em vez de quebrar a tela). */
export function readAnswers(f: Pick<PlanFeedback, "answers"> | null | undefined): StoredAnswers {
  const raw = (f?.answers ?? {}) as Record<string, unknown>;
  const parsed = answersSchema.safeParse(raw);
  const base = parsed.success ? parsed.data : answersSchema.parse({});
  const names = raw.exercise_names;
  return {
    ...base,
    exercise_names:
      names && typeof names === "object" && !Array.isArray(names) ? (names as Record<string, string>) : {},
  };
}

/**
 * Último feedback útil para montar a PRÓXIMA ficha de um aluno.
 * - currentPlanId (opcional): ficha sendo montada. Só vale feedback de um ciclo ANTERIOR a ela
 *   e ainda não vinculado a outra ficha (ou já vinculado a esta).
 */
export async function getRenewalContext(db: Db, studentId: string, currentPlanId?: string) {
  const { data: list, error } = await db
    .from("plan_feedbacks")
    .select("*")
    .eq("student_id", studentId)
    .in("status", ["submitted", "analyzed", "used"])
    .order("submitted_at", { ascending: false, nullsFirst: false })
    .limit(10);
  if (error || !list?.length) return null;

  let currentCreated: string | null = null;
  if (currentPlanId) {
    const { data } = await db.from("workout_plans").select("created_at").eq("id", currentPlanId).maybeSingle();
    currentCreated = data?.created_at ?? null;
  }
  const planIds = [...new Set(list.map((f) => f.plan_id).filter((x): x is string => !!x))];
  const { data: plans } = planIds.length
    ? await db.from("workout_plans").select("id, created_at").in("id", planIds)
    : { data: [] as { id: string; created_at: string }[] };
  const createdBy = new Map((plans ?? []).map((p) => [p.id, p.created_at]));

  const fb = list.find((f) => {
    if (currentPlanId && f.next_plan_id === currentPlanId) return true;
    if (f.next_plan_id) return false;
    if (currentPlanId && f.plan_id === currentPlanId) return false;
    const pc = f.plan_id ? createdBy.get(f.plan_id) : null;
    return !currentCreated || !pc || pc < currentCreated;
  });
  if (!fb) return null;

  const [{ data: review }, prev] = await Promise.all([
    db.from("feedback_reviews").select("technical_notes, recommendations, cycle_analysis").eq("feedback_id", fb.id).maybeSingle(),
    fb.plan_id ? getPlanWithExercises(db, fb.plan_id) : Promise.resolve(null),
  ]);
  return { feedback: fb, answers: readAnswers(fb), review, previous: prev };
}
