"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, optionalText } from "@/lib/validation/common";
import { getYouTubeId } from "@/lib/utils";

const FIELDS = ["name", "muscle_group", "video_url", "execution_tips"] as const;

const schema = z.object({
  name: z.string().trim().min(2, "Informe o nome do exercício.").max(120, "Nome muito longo."),
  muscle_group: z.string().trim().min(2, "Informe o grupo muscular.").max(60),
  video_url: optionalText(300, "Link").refine((v) => v === null || getYouTubeId(v) !== null, "Cole um link válido do YouTube."),
  execution_tips: optionalText(2000, "Dicas"),
});

function revalidate() {
  revalidatePath("/treinador", "layout");
}

function uniqueNameError(error: { code?: string } | null): ActionState | null {
  if (error?.code === "23505") {
    return { error: "Confira os campos destacados.", fieldErrors: { name: "Você já tem um exercício com este nome." } };
  }
  return null;
}

export async function createExercise(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  const parsed = schema.safeParse(formToObject(formData, FIELDS));
  if (!parsed.success) return zodToState(parsed.error);

  const { error } = await supabase.from("exercises").insert({ ...parsed.data, trainer_id: profile.id });
  if (error) return uniqueNameError(error) ?? { error: dbErrorMessage(error) };

  revalidate();
  // "Salvar e adicionar outro" mantém o treinador no formulário.
  if (formData.get("intent") === "another") {
    return { success: `"${parsed.data.name}" adicionado. Cadastre o próximo.` };
  }
  redirect("/treinador/exercicios");
}

export async function updateExercise(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const parsed = schema.safeParse(formToObject(formData, FIELDS));
  if (!parsed.success) return zodToState(parsed.error);

  const { data, error } = await supabase.from("exercises").update(parsed.data).eq("id", id).select("id");
  if (error) return uniqueNameError(error) ?? { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Exercício não encontrado." };

  revalidate();
  redirect("/treinador/exercicios");
}

export async function setExerciseArchived(id: string, archived: boolean): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const { data, error } = await supabase.from("exercises").update({ is_archived: archived }).eq("id", id).select("id");
  if (error) {
    return error.code === "23505"
      ? { error: "Já existe um exercício ativo com este nome. Renomeie um deles antes de restaurar." }
      : { error: dbErrorMessage(error) };
  }
  if (!data?.length) return { error: "Exercício não encontrado." };

  revalidate();
  return { success: archived ? "Exercício arquivado. Ele continua nas fichas em que já está." : "Exercício restaurado." };
}

export async function deleteExercise(id: string): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const { data, error } = await supabase.from("exercises").delete().eq("id", id).select("id");
  if (error) {
    return error.code === "23503"
      ? { error: "Este exercício está em uma ou mais fichas. Remova-o das fichas ou use “Arquivar”." }
      : { error: dbErrorMessage(error) };
  }
  if (!data?.length) return { error: "Exercício não encontrado." };

  revalidate();
  redirect("/treinador/exercicios");
}
