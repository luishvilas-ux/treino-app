"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isTechniqueCode } from "@/lib/techniques";
import { requireTrainer } from "@/lib/dal";
import { dbErrorMessage, isMissingColumn, zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, optionalDate, optionalNumber, optionalText, requiredNumber, uuid } from "@/lib/validation/common";
import { nextSessionName } from "@/lib/utils";

/*
 * Todas as ações usam o cliente Supabase do usuário logado: o RLS garante que
 * o treinador só altera fichas dele (e de alunos dele). As checagens aqui
 * servem para dar mensagens de erro claras.
 */

type Supabase = Awaited<ReturnType<typeof requireTrainer>>["supabase"];
type Direction = "up" | "down";

function revalidate() {
  revalidatePath("/treinador", "layout");
}

// ---------------------------------------------------------------------------
// Fichas
// ---------------------------------------------------------------------------

const PLAN_FIELDS = ["student_id", "name", "description", "start_date", "end_date", "initial_sessions"] as const;

const planSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome da ficha.").max(120, "Nome muito longo."),
    description: optionalText(1000, "Descrição"),
    start_date: optionalDate,
    end_date: optionalDate,
  })
  .refine((d) => !d.start_date || !d.end_date || d.end_date >= d.start_date, {
    message: "O término precisa ser depois do início.",
    path: ["end_date"],
  });

const createPlanSchema = z.intersection(
  planSchema,
  z.object({
    // "eu" = ficha para o próprio treinador ("Meus treinos", migração 007).
    student_id: uuid.or(z.literal("modelo")).or(z.literal("eu")).or(z.literal("")).refine((v) => v !== "", "Escolha o aluno."),
    initial_sessions: requiredNumber({ min: 0, max: 7, int: true, label: "Sessões" }),
  }),
);

export async function createPlan(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  const parsed = createPlanSchema.safeParse(formToObject(formData, PLAN_FIELDS));
  if (!parsed.success) return zodToState(parsed.error);
  const { initial_sessions, student_id, ...plan } = parsed.data;
  const isTemplate = student_id === "modelo";
  const forMe = student_id === "eu";

  const { data: created, error } = await supabase
    .from("workout_plans")
    .insert({
      ...plan,
      trainer_id: profile.id,
      student_id: isTemplate ? null : forMe ? profile.id : student_id,
      is_template: isTemplate,
      is_active: !isTemplate && formData.get("is_active") === "on",
    })
    .select("id")
    .single();
  if (error || !created) {
    if (error?.code === "42501") {
      return { error: forMe ? "Para treinar pelo app, rode antes a migração 007 no Supabase." : "Aluno inválido." };
    }
    return { error: dbErrorMessage(error) };
  }

  if (initial_sessions > 0) {
    const names: string[] = [];
    for (let i = 0; i < initial_sessions; i++) names.push(nextSessionName(names));
    await supabase
      .from("workout_sessions")
      .insert(names.map((name, position) => ({ plan_id: created.id, name, position })));
  }

  revalidate();
  redirect(`/treinador/fichas/${created.id}`);
}

export async function updatePlan(planId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const parsed = planSchema.safeParse(formToObject(formData, PLAN_FIELDS));
  if (!parsed.success) return zodToState(parsed.error);

  const { data, error } = await supabase
    .from("workout_plans")
    .update({ ...parsed.data, is_active: formData.get("is_active") === "on" })
    .eq("id", planId)
    .eq("is_template", false)
    .select("id");
  // Ficha modelo: nunca fica ativa.
  if (!error && !data?.length) {
    const retry = await supabase.from("workout_plans").update(parsed.data).eq("id", planId).eq("is_template", true).select("id");
    if (retry.error) return { error: dbErrorMessage(retry.error) };
    if (!retry.data?.length) return { error: "Ficha não encontrada." };
    revalidate();
    return { success: "Ficha modelo atualizada." };
  }
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Ficha não encontrada." };

  revalidate();
  return { success: "Ficha atualizada." };
}

export async function setPlanActive(planId: string, active: boolean): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const { data, error } = await supabase
    .from("workout_plans")
    .update({ is_active: active })
    .eq("id", planId)
    .eq("is_template", false)
    .select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Ficha não encontrada." };

  revalidate();
  return { success: active ? "Ficha ativada: o aluno já pode vê-la." : "Ficha desativada: o aluno não a vê mais." };
}

/** Versão para formulário de um clique ("Ativar agora" na tela de revisão). */
export async function activatePlan(planId: string, _prev: ActionState, _formData: FormData): Promise<ActionState> {
  return setPlanActive(planId, true);
}

export async function deletePlan(planId: string): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  const { data, error } = await supabase.from("workout_plans").delete().eq("id", planId).select("student_id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Ficha não encontrada." };

  revalidate();
  const owner = data[0].student_id;
  redirect(!owner ? "/treinador/fichas?status=modelos" : owner === profile.id ? "/treinador/fichas" : `/treinador/alunos/${owner}`);
}

const duplicateSchema = z.object({
  target_student_id: uuid.or(z.literal("modelo")).or(z.literal("eu")).or(z.literal("")).refine((v) => v !== "", "Escolha o aluno."),
  new_name: z.string().trim().min(2, "Informe o nome da nova ficha.").max(120),
});

export async function duplicatePlan(planId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  const parsed = duplicateSchema.safeParse(formToObject(formData, ["target_student_id", "new_name"]));
  if (!parsed.success) return zodToState(parsed.error);

  // Função SQL (security invoker): copia ficha + sessões + exercícios numa transação.
  const { data: newId, error } = await supabase.rpc("duplicate_workout_plan", {
    p_plan_id: planId,
    p_target_student_id:
      parsed.data.target_student_id === "modelo" ? null : parsed.data.target_student_id === "eu" ? profile.id : parsed.data.target_student_id,
    p_new_name: parsed.data.new_name,
  });
  if (error || !newId) return { error: dbErrorMessage(error) };

  revalidate();
  redirect(`/treinador/fichas/${newId}?copiada=1`);
}

// ---------------------------------------------------------------------------
// Reordenação genérica (sessões e exercícios da sessão)
// ---------------------------------------------------------------------------

/**
 * Troca o item de lugar com o vizinho e renumera as posições (0, 1, 2...).
 * Renumerar evita problemas com posições repetidas ou "buracos".
 */
async function moveItem(
  supabase: Supabase,
  table: "workout_sessions" | "session_exercises",
  id: string,
  direction: Direction,
): Promise<ActionState> {
  // Irmãos = sessões da mesma ficha, ou exercícios da mesma sessão.
  let siblings: { id: string; position: number }[] | null = null;
  if (table === "workout_sessions") {
    const { data: item } = await supabase.from("workout_sessions").select("plan_id").eq("id", id).maybeSingle();
    if (!item) return { error: "Sessão não encontrada." };
    ({ data: siblings } = await supabase
      .from("workout_sessions")
      .select("id, position")
      .eq("plan_id", item.plan_id)
      .order("position")
      .order("created_at"));
  } else {
    const { data: item } = await supabase.from("session_exercises").select("session_id").eq("id", id).maybeSingle();
    if (!item) return { error: "Exercício não encontrado." };
    ({ data: siblings } = await supabase
      .from("session_exercises")
      .select("id, position")
      .eq("session_id", item.session_id)
      .order("position")
      .order("created_at"));
  }
  if (!siblings) return { error: "Não foi possível reordenar." };

  const ids = siblings.map((s) => s.id);
  const index = ids.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return {};
  [ids[index], ids[target]] = [ids[target], ids[index]];

  const current = siblings;
  const updates = ids
    .map((rowId, position) => ({ rowId, position }))
    .filter(({ rowId, position }) => current.find((s) => s.id === rowId)?.position !== position);

  const results = await Promise.all(
    updates.map(({ rowId, position }) => supabase.from(table).update({ position }).eq("id", rowId)),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) return { error: dbErrorMessage(failed.error) };

  revalidate();
  return {};
}

// ---------------------------------------------------------------------------
// Sessões (Treino A, B, C...)
// ---------------------------------------------------------------------------

export async function addSession(planId: string): Promise<ActionState & { id?: string }> {
  const { supabase } = await requireTrainer();
  const { data: sessions } = await supabase.from("workout_sessions").select("name, position").eq("plan_id", planId);
  const existing = sessions ?? [];

  const { data, error } = await supabase
    .from("workout_sessions")
    .insert({
      plan_id: planId,
      name: nextSessionName(existing.map((s) => s.name)),
      position: existing.reduce((max, s) => Math.max(max, s.position + 1), 0),
    })
    .select("id")
    .single();
  if (error || !data) return { error: dbErrorMessage(error) };

  revalidate();
  return { id: data.id };
}

const sessionSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome da sessão.").max(60, "Nome muito longo."),
  description: optionalText(200, "Descrição"),
});

export async function updateSession(sessionId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const parsed = sessionSchema.safeParse(formToObject(formData, ["name", "description"]));
  if (!parsed.success) return zodToState(parsed.error);

  const { data, error } = await supabase.from("workout_sessions").update(parsed.data).eq("id", sessionId).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Sessão não encontrada." };

  revalidate();
  return { success: "Sessão atualizada." };
}

export async function deleteSession(sessionId: string): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const { data, error } = await supabase.from("workout_sessions").delete().eq("id", sessionId).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Sessão não encontrada." };

  revalidate();
  return {};
}

export async function moveSession(sessionId: string, direction: Direction): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  return moveItem(supabase, "workout_sessions", sessionId, direction);
}

// ---------------------------------------------------------------------------
// Exercícios da sessão
// ---------------------------------------------------------------------------

/** Valores padrão ao adicionar um exercício (o treinador ajusta depois). */
const DEFAULT_PRESCRIPTION = { sets: 3, reps_min: 8, reps_max: 12, rest_seconds: 60 };

export async function addExercisesToSession(sessionId: string, exerciseIds: string[]): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const ids = exerciseIds.filter((id) => uuid.safeParse(id).success);
  if (ids.length === 0) return { error: "Selecione ao menos um exercício." };

  const { data: current } = await supabase.from("session_exercises").select("position").eq("session_id", sessionId);
  const start = (current ?? []).reduce((max, s) => Math.max(max, s.position + 1), 0);

  const { error } = await supabase.from("session_exercises").insert(
    ids.map((exercise_id, i) => ({
      session_id: sessionId,
      exercise_id,
      position: start + i,
      ...DEFAULT_PRESCRIPTION,
    })),
  );
  if (error) return { error: dbErrorMessage(error) };

  revalidate();
  return { success: ids.length === 1 ? "Exercício adicionado." : `${ids.length} exercícios adicionados.` };
}

const SE_FIELDS = ["sets", "reps_min", "reps_max", "rest_seconds", "suggested_load_kg", "notes", "technique"] as const;

const sessionExerciseSchema = z
  .object({
    sets: requiredNumber({ min: 1, max: 20, int: true, label: "Séries" }),
    reps_min: requiredNumber({ min: 1, max: 100, int: true, label: "Reps mín." }),
    reps_max: optionalNumber({ min: 1, max: 100, int: true, label: "Reps máx." }),
    rest_seconds: requiredNumber({ min: 0, max: 900, int: true, label: "Descanso" }),
    suggested_load_kg: optionalNumber({ min: 0, max: 1000, label: "Carga" }),
    notes: optionalText(500, "Observações"),
    technique: z
      .string()
      .optional()
      .transform((v) => (v && isTechniqueCode(v) ? v : null)),
  })
  .refine((d) => d.reps_max === null || d.reps_max >= d.reps_min, {
    message: "O máximo precisa ser maior ou igual ao mínimo.",
    path: ["reps_max"],
  })
  .transform((d) => ({ ...d, reps_max: d.reps_max === d.reps_min ? null : d.reps_max }));

export async function updateSessionExercise(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const parsed = sessionExerciseSchema.safeParse(formToObject(formData, SE_FIELDS));
  if (!parsed.success) return zodToState(parsed.error);

  let { data, error } = await supabase.from("session_exercises").update(parsed.data).eq("id", id).select("id");
  if (isMissingColumn(error)) {
    // Banco ainda sem a coluna "technique" (migração 002 não rodada).
    const { technique, ...rest } = parsed.data;
    if (technique) return { error: "Para usar técnicas, rode antes a atualização do banco (002_tecnicas.sql) no Supabase." };
    ({ data, error } = await supabase.from("session_exercises").update(rest).eq("id", id).select("id"));
  }
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Exercício não encontrado." };

  revalidate();
  return { success: "Salvo." };
}

export async function removeSessionExercise(id: string): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const { data, error } = await supabase.from("session_exercises").delete().eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Exercício não encontrado." };

  revalidate();
  return {};
}

export async function moveSessionExercise(id: string, direction: Direction): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  return moveItem(supabase, "session_exercises", id, direction);
}
