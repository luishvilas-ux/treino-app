"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { sendPush } from "@/lib/push";

const subSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

/** Guarda a inscrição de notificações deste aparelho para o usuário logado. */
export async function savePushSubscription(raw: unknown): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sua sessão expirou. Entre novamente." };
  const parsed = subSchema.safeParse(raw);
  if (!parsed.success) return { error: "Inscrição inválida." };
  const { endpoint, keys } = parsed.data;

  // O mesmo aparelho pode ter sido usado por outra conta antes: a inscrição
  // passa a ser desta conta. (Cliente admin porque a linha antiga é de outro usuário.)
  const admin = createAdminClient();
  const { error } = await admin
    .from("push_subscriptions")
    .upsert({ user_id: profile.id, endpoint, p256dh: keys.p256dh, auth: keys.auth }, { onConflict: "endpoint" });
  if (error) return { error: dbErrorMessage(error) };
  return { success: "Notificações ativadas neste aparelho." };
}

export async function removePushSubscription(endpoint: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sua sessão expirou." };
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { success: "Notificações desativadas neste aparelho." };
}

export async function saveTrainingDays(days: number[]): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sua sessão expirou." };
  const clean = [...new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notification_prefs")
    .upsert({ user_id: profile.id, training_days: clean, enabled: true }, { onConflict: "user_id" });
  if (error) return { error: dbErrorMessage(error) };
  return { success: "Dias salvos." };
}

/** Manda uma notificação de teste para os aparelhos do usuário logado. */
export async function sendTestPush(): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sua sessão expirou." };
  const supabase = await createClient();
  const { data: subs } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", profile.id);
  if (!subs?.length) return { error: "Nenhum aparelho com notificações ativadas." };
  let ok = 0;
  for (const s of subs) {
    const r = await sendPush(s, {
      title: "Treino App",
      body: "Tudo certo! Você vai receber os lembretes por aqui. 💪",
      url: profile.role === "trainer" ? "/treinador" : "/aluno",
      tag: "teste",
    });
    if (r === "ok") ok++;
    if (r === "gone") await supabase.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
  }
  return ok ? { success: "Notificação de teste enviada." } : { error: "Não foi possível enviar. Desative e ative de novo." };
}

/** Marca todos os avisos internos do usuário logado como lidos. */
export async function markAllNotificationsRead(): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sua sessão expirou." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("app_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", profile.id)
    .is("read_at", null);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath(profile.role === "trainer" ? "/treinador" : "/aluno", "layout");
  return { success: "Tudo marcado como lido." };
}
