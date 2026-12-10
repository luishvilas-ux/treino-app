import { connection, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush, type PushPayload, type StoredSubscription } from "@/lib/push";
import { currentMonth, monthStart, paymentStatus, shiftMonth } from "@/lib/billing";
import { planDeadline, plural, toBRDate, todayBR } from "@/lib/utils";
import { runFeedbackNotices } from "@/lib/feedback/cron";

/**
 * Lembretes diários (chamado pela Vercel Cron uma vez por dia, ~9h de Brasília).
 *
 * Seguro mesmo se alguém chamar a URL: cada lembrete é registrado em
 * notification_log e não é enviado duas vezes no mesmo dia. Se a variável
 * CRON_SECRET existir, a chamada também precisa trazê-la.
 */
export const maxDuration = 60;

const INACTIVE_DAYS = 7;
const PLAN_WARN_DAYS = new Set([7, 3, 1, 0]);

export async function GET(request: NextRequest) {
  await connection(); // sempre na hora (nunca pré-gerado no build)
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Não autorizado", { status: 401 });
  }

  const db = createAdminClient();
  const today = todayBR();
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();

  // Feedback do ciclo: avisos dentro do app (+ push genérico), mesmo para quem não ativou push.
  const feedback = await runFeedbackNotices(db, today);

  const { data: subs } = await db.from("push_subscriptions").select("user_id, endpoint, p256dh, auth");
  if (!subs?.length) return Response.json({ sent: 0, feedback: feedback.created });

  const userIds = [...new Set(subs.map((s) => s.user_id))];
  const { data: users } = await db.from("profiles").select("id, role, is_active, full_name").in("id", userIds).eq("is_active", true);
  const subsByUser = new Map<string, StoredSubscription[]>();
  for (const s of subs) subsByUser.set(s.user_id, [...(subsByUser.get(s.user_id) ?? []), s]);

  const outbox: { userId: string; kind: string; payload: PushPayload }[] = [];
  const students = (users ?? []).filter((u) => u.role === "student");
  const trainers = (users ?? []).filter((u) => u.role === "trainer");

  // ---------------------------------------------------------------- Alunos
  if (students.length) {
    const ids = students.map((s) => s.id);
    const [{ data: prefs }, { data: plans }, { data: logs }] = await Promise.all([
      db.from("notification_prefs").select("user_id, training_days, enabled").in("user_id", ids),
      db
        .from("workout_plans")
        .select("id, student_id, name, end_date, sessions:workout_sessions(id, name, position)")
        .in("student_id", ids)
        .eq("is_active", true),
      db
        .from("workout_logs")
        .select("student_id, session_id, finished_at")
        .in("student_id", ids)
        .not("finished_at", "is", null)
        .order("finished_at", { ascending: false })
        .limit(2000),
    ]);

    for (const st of students) {
      const p = prefs?.find((x) => x.user_id === st.id);
      if (p && !p.enabled) continue;
      const myPlans = (plans ?? []).filter((x) => x.student_id === st.id);

      // Ficha perto de vencer
      for (const plan of myPlans) {
        const d = planDeadline(plan.end_date);
        // Se hoje já saiu aviso de feedback desta ficha, não manda outro sobre o fim dela.
        if (d && PLAN_WARN_DAYS.has(d.days) && !feedback.handled.has(plan.id)) {
          outbox.push({
            userId: st.id,
            kind: `plan_end:${plan.id}`,
            payload: {
              title: d.days === 0 ? "Sua ficha termina hoje" : `Sua ficha termina em ${plural(d.days, "dia", "dias")}`,
              body: `"${plan.name}" está chegando ao fim. Fale com seu treinador para montar a próxima.`,
              url: "/aluno",
              tag: "plano",
            },
          });
        }
      }

      // Dia de treino
      const days = p?.training_days ?? [1, 2, 3, 4, 5];
      const myLogs = (logs ?? []).filter((l) => l.student_id === st.id);
      const trainedToday = myLogs.some((l) => l.finished_at && toBRDate(l.finished_at) === today);
      if (days.includes(weekday) && !trainedToday && myPlans.length) {
        const plan = myPlans[0];
        const sessions = [...plan.sessions].sort((a, b) => a.position - b.position);
        const last = myLogs.find((l) => sessions.some((s) => s.id === l.session_id));
        const idx = last ? sessions.findIndex((s) => s.id === last.session_id) : -1;
        const next = sessions.length ? sessions[(idx + 1) % sessions.length] : null;
        outbox.push({
          userId: st.id,
          kind: "training_day",
          payload: {
            title: "Hoje é dia de treino! 💪",
            body: next ? `Próximo: ${next.name} — ${plan.name}` : "Bora treinar?",
            url: next ? `/aluno/treino/${next.id}` : "/aluno",
            tag: "treino",
          },
        });
      }
    }
  }

  // ---------------------------------------------------------------- Treinadores
  for (const tr of trainers) {
    const [{ data: myStudents }, { data: plans }] = await Promise.all([
      db.from("profiles").select("id, created_at").eq("trainer_id", tr.id).eq("role", "student").eq("is_active", true),
      db.from("workout_plans").select("end_date").eq("trainer_id", tr.id).eq("is_active", true).not("end_date", "is", null),
    ]);
    const sids = (myStudents ?? []).map((s) => s.id);
    if (!sids.length) continue;
    const { data: billing } = await db.from("student_billing").select("student_id, due_day").in("student_id", sids).eq("active", true);

    const { data: lastLogs } = await db
      .from("workout_logs")
      .select("student_id, finished_at")
      .in("student_id", sids)
      .not("finished_at", "is", null)
      .order("finished_at", { ascending: false })
      .limit(3000);
    const now = Date.now();
    const missing = (myStudents ?? []).filter((s) => {
      const last = lastLogs?.find((l) => l.student_id === s.id)?.finished_at ?? s.created_at;
      return now - new Date(last).getTime() >= INACTIVE_DAYS * 86_400_000;
    }).length;
    const ending = (plans ?? []).filter((p) => {
      const d = planDeadline(p.end_date);
      return d && d.days <= 3;
    }).length;

    let late = 0;
    if (billing?.length) {
      const months = [shiftMonth(currentMonth(), -1), currentMonth()];
      const { data: paid } = await db
        .from("payments")
        .select("student_id, reference_month")
        .in("student_id", billing.map((b) => b.student_id))
        .in("reference_month", months.map(monthStart));
      for (const b of billing) {
        for (const m of months) {
          const isPaid = paid?.some((x) => x.student_id === b.student_id && x.reference_month === monthStart(m));
          if (paymentStatus({ hasBilling: true, paid: !!isPaid, month: m, dueDay: b.due_day }) === "late") late++;
        }
      }
    }

    const parts = [
      missing && plural(missing, "aluno sumido", "alunos sumidos"),
      ending && plural(ending, "ficha vencendo", "fichas vencendo"),
      late && plural(late, "mensalidade atrasada", "mensalidades atrasadas"),
    ].filter(Boolean);
    if (parts.length) {
      outbox.push({
        userId: tr.id,
        kind: "trainer_daily",
        payload: { title: "Resumo do dia", body: parts.join(" · "), url: "/treinador", tag: "resumo" },
      });
    }
  }

  // ---------------------------------------------------------------- Envio (1x por dia cada)
  let sent = 0;
  for (const item of outbox) {
    const { data: fresh } = await db
      .from("notification_log")
      .upsert({ user_id: item.userId, kind: item.kind, sent_on: today }, { onConflict: "user_id,kind,sent_on", ignoreDuplicates: true })
      .select("user_id");
    if (!fresh?.length) continue; // já enviado hoje
    for (const sub of subsByUser.get(item.userId) ?? []) {
      const r = await sendPush(sub, item.payload);
      if (r === "ok") sent++;
      if (r === "gone") await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    }
  }

  // Limpeza do registro antigo.
  await db.from("notification_log").delete().lt("sent_on", shiftMonth(today.slice(0, 7), -2) + "-01");

  return Response.json({ sent, queued: outbox.length, feedback: feedback.created });
}
