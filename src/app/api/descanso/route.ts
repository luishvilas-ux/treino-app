import { after, connection, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/dal";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push";
import { todayBR } from "@/lib/utils";

/**
 * Aviso de fim do descanso quando o aluno saiu do app.
 *
 * POST { id, endsAt, title, body } → agenda: espera até endsAt e manda push para os
 * aparelhos do aluno (a menos que tenha sido cancelado).
 * POST { cancel: id } → cancela (o aluno voltou ao app antes do fim).
 *
 * Sem tabela nova: o cancelamento fica em notification_log (kind "rest_cancel:<id>"),
 * que o cron já limpa. Melhor esforço: se o servidor reiniciar, o aviso pode não sair
 * (o cronômetro na tela continua certo de qualquer jeito).
 */
export const maxDuration = 300;
const MAX_WAIT_MS = 280_000;

const scheduleSchema = z.object({
  id: z.string().regex(/^[\w-]{6,80}$/),
  endsAt: z.number().int(),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().max(200),
  url: z.string().regex(/^\/aluno\/registro\/[\w-]{1,60}$/).optional(),
});
const cancelSchema = z.object({ cancel: z.string().regex(/^[\w-]{6,80}$/) });

export async function POST(request: NextRequest) {
  await connection();
  const profile = await getCurrentProfile();
  // Aluno, ou treinador ativo treinando em "Meus treinos".
  if (!profile || (profile.role === "trainer" && !profile.is_active)) return new Response("Não autorizado", { status: 401 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }
  const db = createAdminClient();

  const cancel = cancelSchema.safeParse(raw);
  if (cancel.success) {
    await db
      .from("notification_log")
      .upsert(
        { user_id: profile.id, kind: `rest_cancel:${cancel.data.cancel}`, sent_on: todayBR() },
        { onConflict: "user_id,kind,sent_on", ignoreDuplicates: true },
      );
    return Response.json({ ok: true });
  }

  const parsed = scheduleSchema.safeParse(raw);
  if (!parsed.success) return new Response("Dados inválidos", { status: 400 });
  const { id, endsAt, title, body, url } = parsed.data;
  const wait = endsAt - Date.now();
  if (wait < 3_000 || wait > MAX_WAIT_MS) return Response.json({ ok: false, reason: "fora do intervalo" });

  const userId = profile.id;
  after(async () => {
    await new Promise((r) => setTimeout(r, wait));
    const { data: cancelled } = await db
      .from("notification_log")
      .select("user_id")
      .eq("user_id", userId)
      .eq("kind", `rest_cancel:${id}`)
      .limit(1);
    if (cancelled?.length) return;
    const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", userId);
    for (const sub of subs ?? []) {
      const r = await sendPush(sub, { title, body, url: url ?? "/aluno", tag: "descanso" });
      if (r === "gone") await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    }
  });
  return Response.json({ ok: true });
}
