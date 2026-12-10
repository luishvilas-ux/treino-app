import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { dueNotices, resolveSettings, shiftDate } from "./core";
import { notify } from "./notify";

const INVITE =
  "Seu ciclo de treinamento está chegando ao fim! Conte-nos como foi sua experiência para que possamos preparar um novo treino ainda mais adequado aos seus objetivos.";

/**
 * Avisos de feedback do dia (chamado pelo cron diário). Independe de o usuário ter push:
 * o aviso fica dentro do app; o push (genérico, sem dados de saúde) vai junto quando existe.
 * Retorna os ids das fichas que já receberam aviso de feedback hoje (para não repetir o
 * lembrete antigo de "ficha acabando" no mesmo dia).
 */
export async function runFeedbackNotices(db: SupabaseClient<Database>, today: string) {
  const handled = new Set<string>();
  let created = 0;

  const { data: plans, error } = await db
    .from("workout_plans")
    .select("id, name, end_date, student_id, trainer_id, student:profiles!workout_plans_student_id_fkey(full_name, is_active)")
    .eq("is_active", true)
    .eq("is_template", false)
    .gte("end_date", today)
    .lte("end_date", shiftDate(today, 60));
  if (error || !plans?.length) return { handled, created };

  const planIds = plans.map((p) => p.id);
  const trainerIds = [...new Set(plans.map((p) => p.trainer_id))];
  const [{ data: feedbacks, error: fbErr }, { data: settingsRows }] = await Promise.all([
    db.from("plan_feedbacks").select("id, plan_id, status").in("plan_id", planIds),
    db.from("trainer_settings").select("*").in("trainer_id", trainerIds),
  ]);
  if (fbErr) return { handled, created }; // migração 004 não aplicada
  const fbBy = new Map((feedbacks ?? []).map((f) => [f.plan_id, f]));
  const settingsBy = new Map((settingsRows ?? []).map((s) => [s.trainer_id, resolveSettings(s)]));

  for (const plan of plans) {
    if (!plan.student_id || !plan.student?.is_active) continue;
    if (plan.student_id === plan.trainer_id) continue; // ficha pessoal do treinador
    const settings = settingsBy.get(plan.trainer_id) ?? resolveSettings(null);
    const fb = fbBy.get(plan.id);
    const notices = dueNotices({ planId: plan.id, endDate: plan.end_date, today, settings, feedbackStatus: fb?.status });

    for (const n of notices) {
      let ok = false;
      if (n.kind === "feedback_open") {
        ok = await notify(db, {
          userId: plan.student_id,
          kind: n.kind,
          title: "Avalie seu treinamento",
          body: INVITE,
          url: `/aluno/feedback/${plan.id}`,
          dedupeKey: n.key,
          push: { title: "Avalie seu treino", body: "Seu ciclo está chegando ao fim. Conte como foi — leva menos de 2 minutos." },
        });
      } else if (n.kind === "feedback_remind") {
        ok = await notify(db, {
          userId: plan.student_id,
          kind: n.kind,
          title: n.days === 1 ? "Último lembrete: avalie seu treino" : "Lembrete: avalie seu treino",
          body: `A ficha “${plan.name}” termina em ${n.days === 1 ? "1 dia" : `${n.days} dias`}. Sua avaliação ajuda a montar o próximo treino.`,
          url: `/aluno/feedback/${plan.id}`,
          dedupeKey: n.key,
          push: { title: "Avalie seu treino", body: "Falta pouco para o fim do ciclo. Conte como foi o treino." },
        });
      } else {
        const answered = fb && ["submitted", "analyzed", "used"].includes(fb.status);
        ok = await notify(db, {
          userId: plan.trainer_id,
          kind: n.kind,
          title: `Ciclo terminou hoje: ${plan.student?.full_name ?? "aluno"}`,
          body: answered
            ? `A ficha “${plan.name}” termina hoje. O feedback já foi enviado — hora de montar a próxima.`
            : `A ficha “${plan.name}” termina hoje e o aluno ainda não respondeu o feedback.`,
          url: answered && fb ? `/treinador/feedbacks/${fb.id}` : "/treinador/feedbacks",
          dedupeKey: n.key,
          push: { title: "Um ciclo de treino terminou hoje", body: "Abra o app para ver os feedbacks e renovações." },
        });
      }
      if (n.to === "student") handled.add(plan.id);
      if (ok) created++;
    }
  }
  return { handled, created };
}
