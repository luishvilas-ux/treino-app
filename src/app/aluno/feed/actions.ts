"use server";

import { revalidatePath } from "next/cache";
import { requireAthlete } from "@/lib/dal";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { uuid } from "@/lib/validation/common";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push";
import { feedMissing } from "@/lib/feed";
import type { FeedComment } from "@/lib/database.types";

/*
 * Ações do feed. Todas usam o cliente com RLS: o banco confere quem pode ver,
 * curtir, comentar e apagar (migração 008).
 */

const MISSING = "O feed ainda não foi ativado. Rode a migração 008 no Supabase.";

function fail(error: { code?: string; message?: string }): ActionState {
  return { error: feedMissing(error.code) ? MISSING : dbErrorMessage(error) };
}

export async function joinFeed(): Promise<ActionState> {
  const { profile, supabase } = await requireAthlete();
  const { error } = await supabase.from("feed_members").insert({ user_id: profile.id });
  if (error && error.code !== "23505") return fail(error);
  revalidatePath("/aluno", "layout");
  return { success: "Pronto! Seus próximos treinos vão aparecer no feed." };
}

export async function leaveFeed(): Promise<ActionState> {
  const { profile, supabase } = await requireAthlete();
  const { error } = await supabase.from("feed_members").delete().eq("user_id", profile.id);
  if (error) return fail(error);
  revalidatePath("/aluno", "layout");
  return { success: "Você saiu do feed. Seus treinos não aparecem mais lá." };
}

/** Treinador tira alguém do feed do grupo. */
export async function removeFromFeed(userId: string): Promise<ActionState> {
  const { supabase, isTrainer } = await requireAthlete();
  if (!isTrainer || !uuid.safeParse(userId).success) return { error: "Ação não permitida." };
  const { error, count } = await supabase.from("feed_members").delete({ count: "exact" }).eq("user_id", userId);
  if (error) return fail(error);
  if (!count) return { error: "Essa pessoa não está no feed." };
  revalidatePath("/aluno/feed");
  return { success: "Removido do feed." };
}

export async function toggleLike(logId: string, like: boolean): Promise<ActionState> {
  const { profile, supabase } = await requireAthlete();
  if (!uuid.safeParse(logId).success) return { error: "Treino inválido." };
  const { error } = like
    ? await supabase.from("feed_likes").insert({ workout_log_id: logId, user_id: profile.id })
    : await supabase.from("feed_likes").delete().eq("workout_log_id", logId).eq("user_id", profile.id);
  if (error && error.code !== "23505") return fail(error);
  return {};
}

export async function listComments(logId: string): Promise<FeedComment[]> {
  const { supabase } = await requireAthlete();
  if (!uuid.safeParse(logId).success) return [];
  const { data } = await supabase.rpc("feed_comment_list", { p_log: logId });
  return data ?? [];
}

export async function addComment(logId: string, text: string): Promise<ActionState & { comments?: FeedComment[] }> {
  const { profile, supabase } = await requireAthlete();
  const body = text.trim();
  if (!uuid.safeParse(logId).success) return { error: "Treino inválido." };
  if (!body) return { error: "Escreva um comentário." };
  if (body.length > 300) return { error: "Use no máximo 300 caracteres." };

  const { error } = await supabase.from("feed_comments").insert({ workout_log_id: logId, author_id: profile.id, body });
  if (error) return fail(error);

  // O aviso dentro do app é criado pelo banco. Aqui só o push, com texto genérico
  // (o comentário em si não sai do app).
  await pushCommentNotice(logId, profile.id, profile.full_name);
  return { comments: await listComments(logId) };
}

export async function deleteComment(commentId: string, logId: string): Promise<ActionState & { comments?: FeedComment[] }> {
  const { supabase } = await requireAthlete();
  if (!uuid.safeParse(commentId).success || !uuid.safeParse(logId).success) return { error: "Comentário inválido." };
  const { error, count } = await supabase.from("feed_comments").delete({ count: "exact" }).eq("id", commentId);
  if (error) return fail(error);
  if (!count) return { error: "Você não pode apagar este comentário." };
  return { comments: await listComments(logId) };
}

async function pushCommentNotice(logId: string, authorId: string, authorName: string) {
  try {
    const db = createAdminClient();
    const { data: log } = await db.from("workout_logs").select("student_id").eq("id", logId).maybeSingle();
    if (!log || log.student_id === authorId) return;
    const { data: prefs } = await db.from("notification_prefs").select("enabled").eq("user_id", log.student_id).maybeSingle();
    if (prefs && !prefs.enabled) return;
    const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", log.student_id);
    const who = authorName.trim().split(/\s+/)[0] || "Alguém";
    for (const sub of subs ?? []) {
      const r = await sendPush(sub, { title: `${who} comentou no seu treino`, body: "Toque para ver no feed.", url: `/aluno/feed#t-${logId}`, tag: "feed_comment" });
      if (r === "gone") await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    }
  } catch {
    console.error("[feed] falha ao enviar aviso de comentário");
  }
}

// ----------------------------------------------------------------------------- desafios (migração 009)

const CH_MISSING = "Os desafios ainda não foram ativados. Rode a migração 009 no Supabase.";
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** Treinador cria um desafio para a turma do feed (ex.: "Dezembro: 12 treinos"). */
export async function createChallenge(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, isTrainer } = await requireAthlete();
  if (!isTrainer) return { error: "Só o treinador cria desafios." };
  const title = String(formData.get("title") ?? "").trim();
  const target = Number(formData.get("target"));
  const starts_on = String(formData.get("starts_on") ?? "");
  const ends_on = String(formData.get("ends_on") ?? "");
  const show_ranking = formData.get("show_ranking") === "on";
  if (title.length < 3 || title.length > 60) return { error: "Dê um nome de 3 a 60 letras ao desafio." };
  if (!Number.isInteger(target) || target < 1 || target > 60) return { error: "A meta precisa ser de 1 a 60 treinos." };
  if (!isoDate.test(starts_on) || !isoDate.test(ends_on) || ends_on < starts_on) return { error: "Confira as datas de início e fim." };
  if ((Date.parse(ends_on) - Date.parse(starts_on)) / 86_400_000 > 92) return { error: "O desafio pode durar até 3 meses." };
  const { error } = await supabase.from("feed_challenges").insert({ title, target, starts_on, ends_on, show_ranking });
  if (error) return { error: feedMissing(error.code) ? CH_MISSING : dbErrorMessage(error) };
  revalidatePath("/aluno/feed");
  return { success: "Desafio criado! A turma já vê no feed." };
}

export async function deleteChallenge(id: string): Promise<ActionState> {
  const { supabase, isTrainer } = await requireAthlete();
  if (!isTrainer || !uuid.safeParse(id).success) return { error: "Não autorizado." };
  const { error } = await supabase.from("feed_challenges").delete().eq("id", id);
  if (error) return { error: feedMissing(error.code) ? CH_MISSING : dbErrorMessage(error) };
  revalidatePath("/aluno/feed");
  return { success: "Desafio apagado." };
}
