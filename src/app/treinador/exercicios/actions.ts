"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, optionalText } from "@/lib/validation/common";
import { getYouTubeId } from "@/lib/utils";
import { EXERCISE_CATALOG, normalizeName } from "@/lib/exercise-catalog";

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

/**
 * Importa exercícios do banco pronto para a biblioteca do treinador.
 * Pula os que já existem (mesmo nome) e reativa os que estavam arquivados.
 */
export async function importCatalogExercises(names: string[]): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  const wanted = new Set(names.map(normalizeName));
  const items = EXERCISE_CATALOG.filter((e) => wanted.has(normalizeName(e.name)));
  if (!items.length) return { error: "Selecione pelo menos um exercício." };

  const { data: existing, error: readError } = await supabase.from("exercises").select("id, name, is_archived");
  if (readError) return { error: dbErrorMessage(readError) };
  const byName = new Map((existing ?? []).map((e) => [normalizeName(e.name), e]));

  const toInsert = items.filter((e) => !byName.has(normalizeName(e.name)));
  const toRestore = items
    .map((e) => byName.get(normalizeName(e.name)))
    .filter((e): e is NonNullable<typeof e> => Boolean(e?.is_archived));

  if (toInsert.length) {
    const { error } = await supabase.from("exercises").insert(
      toInsert.map((e) => ({
        trainer_id: profile.id,
        name: e.name,
        muscle_group: e.muscle_group,
        execution_tips: e.tips,
        video_url: e.video ?? null,
      })),
    );
    if (error) return { error: dbErrorMessage(error) };
  }
  if (toRestore.length) {
    const { error } = await supabase
      .from("exercises")
      .update({ is_archived: false })
      .in(
        "id",
        toRestore.map((e) => e.id),
      );
    if (error) return { error: dbErrorMessage(error) };
  }

  revalidate();
  const added = toInsert.length + toRestore.length;
  const skipped = items.length - added;
  if (!added) return { success: "Todos os selecionados já estavam na sua biblioteca." };
  return {
    success: `${added} ${added === 1 ? "exercício adicionado" : "exercícios adicionados"} à sua biblioteca.${
      skipped ? ` ${skipped} já existia${skipped === 1 ? "" : "m"}.` : ""
    }`,
  };
}

/** Coloca o vídeo do banco nos exercícios da biblioteca que estão sem vídeo. */
export async function syncCatalogVideos(): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const videos = new Map(EXERCISE_CATALOG.filter((e) => e.video).map((e) => [normalizeName(e.name), e.video!]));
  const { data, error } = await supabase.from("exercises").select("id, name").is("video_url", null);
  if (error) return { error: dbErrorMessage(error) };

  const updates = (data ?? []).flatMap((e) => {
    const video = videos.get(normalizeName(e.name));
    return video ? [{ id: e.id, video }] : [];
  });
  for (const u of updates) {
    const { error: upError } = await supabase.from("exercises").update({ video_url: u.video }).eq("id", u.id);
    if (upError) return { error: dbErrorMessage(upError) };
  }

  revalidate();
  if (!updates.length) return { success: "Nenhum exercício da sua biblioteca estava sem vídeo do banco." };
  return { success: `Vídeo adicionado em ${updates.length} ${updates.length === 1 ? "exercício" : "exercícios"}.` };
}
