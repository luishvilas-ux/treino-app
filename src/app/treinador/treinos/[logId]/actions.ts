"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { createAdminClient } from "@/lib/supabase/admin";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { uuid } from "@/lib/validation/common";
import { notify } from "@/lib/feedback/notify";
import { REACTION_EMOJIS } from "@/lib/reactions";

const schema = z
  .object({
    emoji: z.enum(REACTION_EMOJIS).nullable(),
    message: z.string().trim().max(500, "O recado pode ter até 500 caracteres.").nullable(),
  })
  .refine((v) => v.emoji || v.message, { message: "Escolha um emoji ou escreva um recado." });

const MISSING = "Para usar os recados, rode no Supabase a migração 005_reacoes.sql.";

function revalidate(logId: string) {
  revalidatePath(`/treinador/treinos/${logId}`);
  revalidatePath(`/aluno/historico/${logId}`);
  revalidatePath("/aluno/historico");
}

/** Professor reage (emoji) e/ou deixa um recado em um treino concluído do aluno. */
export async function saveReaction(logId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  if (!uuid.safeParse(logId).success) return { error: "Treino inválido." };
  const parsed = schema.safeParse({
    emoji: (formData.get("emoji") as string) || null,
    message: ((formData.get("message") as string) ?? "").trim() || null,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados." };

  // RLS: o professor só enxerga treinos dos próprios alunos.
  const { data: log } = await supabase
    .from("workout_logs")
    .select("id, student_id, session_name, finished_at")
    .eq("id", logId)
    .maybeSingle();
  if (!log) return { error: "Treino não encontrado." };
  if (!log.finished_at) return { error: "Só dá para reagir a treinos concluídos." };

  const { data: existing, error: readError } = await supabase
    .from("workout_reactions")
    .select("workout_log_id")
    .eq("workout_log_id", logId)
    .maybeSingle();
  if (readError) return { error: ["PGRST205", "42P01"].includes(readError.code ?? "") ? MISSING : dbErrorMessage(readError) };

  const { error } = await supabase
    .from("workout_reactions")
    .upsert({ workout_log_id: logId, trainer_id: profile.id, ...parsed.data }, { onConflict: "workout_log_id" });
  if (error) return { error: dbErrorMessage(error) };

  // Avisa o aluno só na primeira vez (editar o recado não manda outra notificação).
  if (!existing) {
    const { emoji, message } = parsed.data;
    const preview = [emoji, message && (message.length > 90 ? `${message.slice(0, 90)}…` : message)].filter(Boolean).join(" ");
    await notify(createAdminClient(), {
      userId: log.student_id,
      kind: "reaction",
      title: `${profile.full_name?.split(" ")[0] || "Seu treinador"} comentou seu treino`,
      body: `${log.session_name || "Treino"}: ${preview}`,
      url: `/aluno/historico/${logId}`,
      dedupeKey: `reaction:${logId}`,
      // Push sai do app: texto genérico, sem o recado.
      push: { title: "Recado do seu treinador 💬", body: "Tem um comentário novo em um treino seu. Toque para ver." },
    });
  }
  revalidate(logId);
  return { success: existing ? "Recado atualizado." : "Enviado! O aluno foi avisado." };
}

export async function deleteReaction(logId: string): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!uuid.safeParse(logId).success) return { error: "Treino inválido." };
  const { error } = await supabase.from("workout_reactions").delete().eq("workout_log_id", logId);
  if (error) return { error: dbErrorMessage(error) };
  revalidate(logId);
  return { success: "Recado removido." };
}
