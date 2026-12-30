import "server-only";
import { dbErrorMessage, isMissingColumn } from "@/lib/action-state";
import type { requireTrainer } from "@/lib/dal";
import type { GeneratedPlan } from "@/lib/ai/plan-generator";

/*
 * Grava uma ficha "rascunho" (inativa) no banco a partir de um plano estruturado.
 * Usado tanto pela geração por IA (API) quanto pela importação de fichas
 * geradas no Claude. Valida e ajusta os números antes de gravar.
 */

type Db = Awaited<ReturnType<typeof requireTrainer>>["supabase"];

export type LibraryExercise = { id: string; name: string; muscle_group: string };

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

export const normalizeName = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

export type SavePlanResult = { error: string } | { planId: string; skipped: string[] };

export async function savePlanDraft({
  supabase,
  trainerId,
  studentId,
  plan,
  library,
  allowNew,
  maxSessions,
  fallbackName,
}: {
  supabase: Db;
  trainerId: string;
  studentId: string;
  plan: GeneratedPlan;
  /** Biblioteca na mesma ordem usada para gerar os códigos E1, E2... */
  library: LibraryExercise[];
  allowNew: boolean;
  maxSessions: number;
  fallbackName: string;
}): Promise<SavePlanResult> {
  const refs = library.map((e, i) => ({ ref: `E${i + 1}`, ...e }));
  const byRef = new Map(refs.map((e) => [e.ref.toUpperCase(), e.id]));
  const byName = new Map(refs.map((e) => [normalizeName(e.name), e.id]));

  // Resolve cada exercício para um id da biblioteca, criando os novos.
  const newExercises = new Map<string, { name: string; muscle_group: string }>();
  for (const s of plan.sessions) {
    for (const e of s.exercises) {
      const ref = e.library_ref?.trim().toUpperCase();
      if (ref && byRef.has(ref)) continue;
      const name = e.new_exercise_name?.trim();
      if (!allowNew || !name) continue;
      const key = normalizeName(name);
      if (!byName.has(key) && !newExercises.has(key)) {
        newExercises.set(key, { name: name.slice(0, 120), muscle_group: e.new_exercise_muscle_group ?? "Corpo inteiro" });
      }
    }
  }
  if (newExercises.size) {
    const { data: created, error } = await supabase
      .from("exercises")
      .insert([...newExercises.values()].map((e) => ({ ...e, trainer_id: trainerId })))
      .select("id, name");
    if (error) return { error: dbErrorMessage(error) };
    for (const e of created ?? []) byName.set(normalizeName(e.name), e.id);
  }

  const resolve = (e: GeneratedPlan["sessions"][number]["exercises"][number]) => {
    const ref = e.library_ref?.trim().toUpperCase();
    if (ref && byRef.has(ref)) return byRef.get(ref)!;
    return e.new_exercise_name ? byName.get(normalizeName(e.new_exercise_name)) : undefined;
  };

  // Cria a ficha INATIVA: o aluno só vê depois que o treinador revisar e ativar.
  const { data: createdPlan, error: planError } = await supabase
    .from("workout_plans")
    .insert({
      trainer_id: trainerId,
      student_id: studentId,
      name: (plan.plan_name.trim() || fallbackName).slice(0, 120),
      description: plan.description.trim().slice(0, 1000) || null,
      is_active: false,
    })
    .select("id")
    .single();
  if (planError || !createdPlan) return { error: dbErrorMessage(planError) };

  const sessions = plan.sessions.slice(0, maxSessions);
  const { data: createdSessions, error: sessionError } = await supabase
    .from("workout_sessions")
    .insert(
      sessions.map((s, position) => ({
        plan_id: createdPlan.id,
        name: s.name.trim().slice(0, 60) || `Treino ${String.fromCharCode(65 + position)}`,
        description: s.description.trim().slice(0, 300) || null,
        position,
      })),
    )
    .select("id, position");
  if (sessionError) return { error: dbErrorMessage(sessionError) };

  const skipped: string[] = [];
  const rows = (createdSessions ?? []).flatMap((cs) =>
    sessions[cs.position].exercises.flatMap((e) => {
      const exercise_id = resolve(e);
      if (!exercise_id) {
        skipped.push(e.new_exercise_name?.trim() || e.library_ref?.trim() || "exercício sem nome");
        return [];
      }
      const reps_min = clamp(e.reps_min, 1, 100);
      const reps_max = e.reps_max ? clamp(e.reps_max, 1, 100) : null;
      return [
        {
          session_id: cs.id,
          exercise_id,
          sets: clamp(e.sets, 1, 20),
          reps_min,
          reps_max: reps_max && reps_max > reps_min ? reps_max : null,
          rest_seconds: clamp(e.rest_seconds, 0, 900),
          notes: e.notes?.trim().slice(0, 500) || null,
          technique: e.technique ?? null,
        },
      ];
    }),
  );
  // Posição sequencial dentro de cada sessão.
  const counters = new Map<string, number>();
  const positioned = rows.map((r) => {
    const position = counters.get(r.session_id) ?? 0;
    counters.set(r.session_id, position + 1);
    return { ...r, position };
  });
  if (positioned.length) {
    let { error } = await supabase.from("session_exercises").insert(positioned);
    // Banco ainda sem a coluna "technique" (migração 002 não rodada): grava sem ela.
    if (isMissingColumn(error)) {
      ({ error } = await supabase
        .from("session_exercises")
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        .insert(positioned.map(({ technique: _t, ...rest }) => rest)));
    }
    if (error) return { error: dbErrorMessage(error) };
  }

  return { planId: createdPlan.id, skipped };
}
