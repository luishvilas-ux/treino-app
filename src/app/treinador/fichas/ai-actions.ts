"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { isMissingColumn, dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, optionalText, requiredNumber, uuid } from "@/lib/validation/common";
import { AiPlanError, generatePlan, isAiConfigured } from "@/lib/ai/plan-generator";

const LEVELS = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" } as const;
const EQUIPMENT = {
  academia: "Academia completa (máquinas, polias, barras e halteres)",
  basica: "Academia básica (halteres, barras, banco e algumas máquinas)",
  casa: "Em casa (halteres, elásticos e peso do corpo)",
} as const;

const schema = z.object({
  student_id: uuid.or(z.literal("")).refine((v) => v !== "", "Escolha o aluno."),
  sessions: requiredNumber({ min: 1, max: 6, int: true, label: "Sessões" }),
  level: z.enum(Object.keys(LEVELS) as [keyof typeof LEVELS], { error: "Escolha o nível." }),
  minutes: requiredNumber({ min: 20, max: 150, int: true, label: "Duração" }),
  equipment: z.enum(Object.keys(EQUIPMENT) as [keyof typeof EQUIPMENT], { error: "Escolha os equipamentos." }),
  focus: optionalText(200, "Foco"),
  instructions: optionalText(1500, "Instruções"),
});

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

function ageFrom(birth: string | null) {
  if (!birth) return null;
  const b = new Date(`${birth}T12:00:00`);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) age--;
  return age > 0 && age < 120 ? age : null;
}

export async function generatePlanWithAI(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  if (!isAiConfigured()) {
    return { error: "A IA ainda não foi configurada (falta a ANTHROPIC_API_KEY na Vercel)." };
  }

  const parsed = schema.safeParse(
    formToObject(formData, ["student_id", "sessions", "level", "minutes", "equipment", "focus", "instructions"]),
  );
  if (!parsed.success) return zodToState(parsed.error);
  const input = parsed.data;
  const allowNew = formData.get("allow_new") === "on";

  const [{ data: student }, { data: library }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, goal, notes, birth_date").eq("id", input.student_id).maybeSingle(),
    supabase.from("exercises").select("id, name, muscle_group").eq("is_archived", false).order("name"),
  ]);
  if (!student) return { error: "Aluno não encontrado." };
  if (!allowNew && !library?.length) {
    return { error: "Sua biblioteca está vazia. Cadastre exercícios ou permita que a IA crie novos." };
  }

  const refs = (library ?? []).map((e, i) => ({ ref: `E${i + 1}`, ...e }));
  const byRef = new Map(refs.map((e) => [e.ref.toUpperCase(), e.id]));
  const byName = new Map(refs.map((e) => [normalize(e.name), e.id]));

  let plan;
  try {
    plan = await generatePlan({
      sessions: input.sessions,
      level: LEVELS[input.level],
      minutes: input.minutes,
      equipment: EQUIPMENT[input.equipment],
      focus: input.focus,
      instructions: input.instructions,
      allowNewExercises: allowNew,
      student: { goal: student.goal, notes: student.notes, age: ageFrom(student.birth_date) },
      library: refs.map(({ ref, name, muscle_group }) => ({ ref, name, muscle_group })),
    });
  } catch (error) {
    if (error instanceof AiPlanError) return { error: error.message };
    console.error("[ia] erro inesperado:", error);
    return { error: "Não foi possível gerar a ficha agora. Tente de novo." };
  }

  // Resolve cada exercício para um id da biblioteca, criando os novos.
  const newExercises = new Map<string, { name: string; muscle_group: string }>();
  for (const s of plan.sessions) {
    for (const e of s.exercises) {
      const ref = e.library_ref?.trim().toUpperCase();
      if (ref && byRef.has(ref)) continue;
      const name = e.new_exercise_name?.trim();
      if (!allowNew || !name) continue;
      const key = normalize(name);
      if (!byName.has(key) && !newExercises.has(key)) {
        newExercises.set(key, { name: name.slice(0, 120), muscle_group: e.new_exercise_muscle_group ?? "Corpo inteiro" });
      }
    }
  }
  if (newExercises.size) {
    const { data: created, error } = await supabase
      .from("exercises")
      .insert([...newExercises.values()].map((e) => ({ ...e, trainer_id: profile.id })))
      .select("id, name");
    if (error) return { error: dbErrorMessage(error) };
    for (const e of created ?? []) byName.set(normalize(e.name), e.id);
  }

  const resolve = (e: (typeof plan.sessions)[number]["exercises"][number]) => {
    const ref = e.library_ref?.trim().toUpperCase();
    if (ref && byRef.has(ref)) return byRef.get(ref)!;
    return e.new_exercise_name ? byName.get(normalize(e.new_exercise_name)) : undefined;
  };

  // Cria a ficha INATIVA: o aluno só vê depois que o treinador revisar e ativar.
  const { data: createdPlan, error: planError } = await supabase
    .from("workout_plans")
    .insert({
      trainer_id: profile.id,
      student_id: student.id,
      name: (plan.plan_name.trim() || "Ficha gerada por IA").slice(0, 120),
      description: plan.description.trim().slice(0, 1000) || null,
      is_active: false,
    })
    .select("id")
    .single();
  if (planError || !createdPlan) return { error: dbErrorMessage(planError) };

  const sessions = plan.sessions.slice(0, input.sessions);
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

  const rows = (createdSessions ?? []).flatMap((cs) =>
    sessions[cs.position].exercises.flatMap((e) => {
      const exercise_id = resolve(e);
      if (!exercise_id) return [];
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

  revalidatePath("/treinador", "layout");
  redirect(`/treinador/fichas/${createdPlan.id}?ia=1`);
}
