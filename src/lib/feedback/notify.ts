import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { sendPush } from "@/lib/push";

type Admin = SupabaseClient<Database>;

export type InAppNotice = {
  userId: string;
  kind: string;
  /** Texto dentro do app (pode citar nome do aluno/ficha; NUNCA detalhes de saúde). */
  title: string;
  body?: string;
  url?: string;
  /** Mesma chave = mesmo aviso: nunca é criado duas vezes. */
  dedupeKey: string;
  /**
   * Texto do push (vai para o serviço de notificações do celular, fora do app):
   * sempre genérico. Omitir = sem push.
   */
  push?: { title: string; body: string };
};

/**
 * Cria um aviso interno (app_notifications) e, se for novo, manda push genérico
 * para os aparelhos do usuário. Nunca lança erro: falha de aviso não pode
 * atrapalhar a ação principal. Precisa do cliente admin (só o servidor cria avisos).
 */
export async function notify(db: Admin, n: InAppNotice): Promise<boolean> {
  try {
    const { data, error } = await db
      .from("app_notifications")
      .upsert(
        { user_id: n.userId, kind: n.kind, title: n.title, body: n.body ?? "", url: n.url ?? null, dedupe_key: n.dedupeKey },
        { onConflict: "user_id,dedupe_key", ignoreDuplicates: true },
      )
      .select("id");
    // Sem a caixa de avisos (migração 004 não aplicada): ainda manda o push, se houver.
    const noInbox = !!error && ["PGRST205", "42P01"].includes(error.code ?? "");
    if (error && !noInbox) {
      console.error("[notify] falha ao gravar aviso:", error.code);
      return false;
    }
    if (!noInbox && !data?.length) return false; // já existia: não repete

    if (n.push) {
      const { data: prefs } = await db.from("notification_prefs").select("enabled").eq("user_id", n.userId).maybeSingle();
      if (prefs && !prefs.enabled) return true;
      const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", n.userId);
      for (const sub of subs ?? []) {
        const r = await sendPush(sub, { ...n.push, url: n.url, tag: n.kind });
        if (r === "gone") await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      }
    }
    return true;
  } catch {
    console.error("[notify] falha inesperada ao avisar");
    return false;
  }
}
