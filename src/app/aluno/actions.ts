"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAthlete } from "@/lib/dal";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, optionalNumber, optionalText, uuid } from "@/lib/validation/common";

/*
 * Ações do aluno. Todas usam o cliente com RLS: o banco garante que o aluno
 * só cria/altera os próprios registros, e só em sessões de fichas ativas.
 */

/** Um treino não finalizado há mais que isso é considerado abandonado. */
const RESUME_WINDOW_HOURS = 12;

function resumeCutoffIso() {
  return new Date(Date.now() - RESUME_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
}

export async function startWorkout(sessionId: string): Promise<ActionState> {
  const { profile, supabase, isTrainer } = await requireAthlete();
  if (!profile.is_active) return { error: "Seu acesso está desativado. Fale com seu treinador." };
  if (!uuid.safeParse(sessionId).success) return { error: "Treino inválido." };

  // Retoma um treino desta mesma sessão que ficou em andamento.
  const { data: open } = await supabase
    .from("workout_logs")
    .select("id")
    .eq("student_id", profile.id)
    .eq("session_id", sessionId)
    .is("finished_at", null)
    .gte("started_at", resumeCutoffIso())
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let logId = open?.id;
  if (!logId) {
    const { data, error } = await supabase
      .from("workout_logs")
      .insert({ student_id: profile.id, session_id: sessionId })
      .select("id")
      .single();
    if (isTrainer && error?.code === "42501") {
      return { error: "Para treinar pelo app, rode antes a migração 007 no Supabase e deixe sua ficha ativa." };
    }
    if (error || !data) return { error: dbErrorMessage(error) };
    logId = data.id;
  }

  revalidatePath("/aluno", "layout");
  redirect(`/aluno/registro/${logId}`);
}

const setSchema = z.object({
  load_kg: z.number().min(0).max(1000).nullable(),
  reps_done: z.number().int().min(0).max(200).nullable(),
  completed: z.boolean(),
});

/**
 * Grava (ou atualiza) uma série. Chamado a cada toque no "concluir série" e
 * ao editar uma série já concluída. Não revalida a página: no registro do
 * treino o estado da tela é a referência, e isso deixa o toque instantâneo.
 */
export async function saveSet(
  logId: string,
  sessionExerciseId: string,
  setNumber: number,
  values: { load_kg: number | null; reps_done: number | null; completed: boolean },
): Promise<ActionState> {
  const { supabase } = await requireAthlete();
  if (!uuid.safeParse(logId).success || !uuid.safeParse(sessionExerciseId).success) {
    return { error: "Registro inválido." };
  }
  if (!Number.isInteger(setNumber) || setNumber < 1 || setNumber > 50) return { error: "Série inválida." };
  const parsed = setSchema.safeParse(values);
  if (!parsed.success) return { error: "Confira a carga e as repetições." };

  const { error } = await supabase.from("set_logs").upsert(
    {
      workout_log_id: logId,
      session_exercise_id: sessionExerciseId,
      set_number: setNumber,
      ...parsed.data,
    },
    { onConflict: "workout_log_id,session_exercise_id,set_number" },
  );
  if (error) return { error: dbErrorMessage(error) };
  return {};
}

const finishSchema = z.object({
  perceived_effort: optionalNumber({ min: 1, max: 10, int: true, label: "Esforço" }),
  comment: optionalText(1000, "Comentário"),
});

export async function finishWorkout(logId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireAthlete();
  const parsed = finishSchema.safeParse(formToObject(formData, ["perceived_effort", "comment"]));
  if (!parsed.success) return zodToState(parsed.error);

  const { data, error } = await supabase
    .from("workout_logs")
    .update({ ...parsed.data, finished_at: new Date().toISOString() })
    .eq("id", logId)
    .eq("student_id", profile.id)
    .is("finished_at", null)
    .select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Treino não encontrado ou já finalizado." };

  revalidatePath("/aluno", "layout");
  redirect(`/aluno/historico/${logId}?concluido=1`);
}

export async function discardWorkout(logId: string): Promise<ActionState> {
  const { profile, supabase } = await requireAthlete();
  const { error } = await supabase
    .from("workout_logs")
    .delete()
    .eq("id", logId)
    .eq("student_id", profile.id)
    .is("finished_at", null);
  if (error) return { error: dbErrorMessage(error) };

  revalidatePath("/aluno", "layout");
  redirect("/aluno");
}

/**
 * "Já fiz este treino": registra a sessão como concluída sem anotar séries.
 * Conta para o progresso da ficha e para a sugestão do próximo treino.
 */
export async function quickCompleteWorkout(sessionId: string): Promise<ActionState> {
  const { profile, supabase } = await requireAthlete();
  if (!profile.is_active) return { error: "Seu acesso está desativado. Fale com seu treinador." };
  if (!uuid.safeParse(sessionId).success) return { error: "Treino inválido." };

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("workout_logs")
    .insert({ student_id: profile.id, session_id: sessionId, started_at: now, finished_at: now })
    .select("id")
    .single();
  if (error || !data) return { error: dbErrorMessage(error) };

  revalidatePath("/aluno", "layout");
  redirect(`/aluno/historico/${data.id}?concluido=1`);
}
