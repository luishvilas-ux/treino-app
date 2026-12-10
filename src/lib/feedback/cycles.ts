import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { colorStatus, daysUntil, type ColorStatus, type FeedbackSettings } from "./core";

type Db = SupabaseClient<Database>;

export type CycleRow = {
  key: string;
  studentId: string;
  studentName: string;
  planId: string | null;
  planName: string;
  planActive: boolean;
  endDate: string | null;
  daysLeft: number | null;
  feedback: {
    id: string;
    status: string;
    satisfaction: number | null;
    adherence: string | null;
    intensity: string | null;
    progress: string | null;
    has_pain: boolean | null;
    pain_level: number | null;
    submitted_at: string | null;
    next_plan_id: string | null;
  } | null;
  reviewStatus: string | null;
  color: ColorStatus;
};

/**
 * Ciclos do professor logado (RLS garante: só os próprios alunos).
 * Linha = um feedback, ou uma ficha ativa dentro da janela de feedback que ainda não tem feedback.
 */
export async function loadTrainerCycles(db: Db, opts: { today: string; settings: FeedbackSettings; studentId?: string }) {
  let plansQ = db
    .from("workout_plans")
    .select("id, name, end_date, is_active, student_id, student:profiles!workout_plans_student_id_fkey(id, full_name)")
    .eq("is_template", false);
  let fbQ = db
    .from("plan_feedbacks")
    .select("id, plan_id, student_id, status, satisfaction, adherence, intensity, progress, has_pain, pain_level, submitted_at, next_plan_id, plan_name, plan_end_date, created_at")
    .order("created_at", { ascending: false });
  if (opts.studentId) {
    plansQ = plansQ.eq("student_id", opts.studentId);
    fbQ = fbQ.eq("student_id", opts.studentId);
  }
  const [{ data: allPlans }, { data: feedbacks, error }, { data: students }] = await Promise.all([
    plansQ,
    fbQ,
    db.from("profiles").select("id, full_name").eq("role", "student"),
  ]);
  // Só fichas de alunos (a ficha pessoal do treinador, "Meus treinos", não entra no ciclo de feedback).
  const studentIds = new Set((students ?? []).map((s) => s.id));
  const plans = (allPlans ?? []).filter((p) => p.student_id && studentIds.has(p.student_id));
  if (error) return { rows: [] as CycleRow[], installed: false };

  const fbIds = (feedbacks ?? []).map((f) => f.id);
  const { data: reviews } = fbIds.length
    ? await db.from("feedback_reviews").select("feedback_id, status").in("feedback_id", fbIds)
    : { data: [] as { feedback_id: string; status: string }[] };
  const reviewBy = new Map((reviews ?? []).map((r) => [r.feedback_id, r.status]));
  const planBy = new Map((plans ?? []).map((p) => [p.id, p]));
  const nameBy = new Map((students ?? []).map((s) => [s.id, s.full_name]));

  const rows: CycleRow[] = [];
  const withFeedback = new Set<string>();
  for (const f of feedbacks ?? []) {
    const plan = f.plan_id ? planBy.get(f.plan_id) : undefined;
    if (f.plan_id) withFeedback.add(f.plan_id);
    const endDate = plan?.end_date ?? f.plan_end_date;
    rows.push({
      key: f.id,
      studentId: f.student_id,
      studentName: nameBy.get(f.student_id) ?? "Aluno",
      planId: f.plan_id,
      planName: plan?.name ?? f.plan_name ?? "Ficha removida",
      planActive: !!plan?.is_active,
      endDate,
      daysLeft: endDate ? daysUntil(endDate, opts.today) : null,
      feedback: f,
      reviewStatus: reviewBy.get(f.id) ?? null,
      color: colorStatus(f),
    });
  }
  for (const p of plans ?? []) {
    if (!p.is_active || !p.end_date || !p.student_id || withFeedback.has(p.id)) continue;
    const days = daysUntil(p.end_date, opts.today);
    if (days > opts.settings.feedback_lead_days) continue;
    rows.push({
      key: `plan:${p.id}`,
      studentId: p.student_id,
      studentName: p.student?.full_name ?? nameBy.get(p.student_id) ?? "Aluno",
      planId: p.id,
      planName: p.name,
      planActive: true,
      endDate: p.end_date,
      daysLeft: days,
      feedback: null,
      reviewStatus: null,
      color: "pending",
    });
  }

  const order: Record<ColorStatus, number> = { critical: 0, received: 1, pending: 2, analyzed: 3, closed: 4 };
  rows.sort((a, b) => order[a.color] - order[b.color] || (a.endDate ?? "9999").localeCompare(b.endDate ?? "9999"));

  return { rows, installed: true, activePlans: (plans ?? []).filter((p) => p.is_active && p.student_id) };
}

/** Indicadores da central. */
export function cycleIndicators(rows: CycleRow[], activePlans: { end_date: string | null }[], today: string, leadDays: number) {
  const days = activePlans.filter((p) => p.end_date).map((p) => daysUntil(p.end_date!, today));
  const answered = rows.filter((r) => r.feedback && ["submitted", "analyzed", "used"].includes(r.feedback.status));
  const sats = answered.map((r) => r.feedback!.satisfaction).filter((n): n is number => n != null);
  return {
    nearExpiry: days.filter((d) => d >= 0 && d <= leadDays).length,
    expired: days.filter((d) => d < 0).length,
    received: answered.length,
    pending: rows.filter((r) => r.color === "pending").length,
    notAnalyzed: rows.filter((r) => r.feedback?.status === "submitted").length,
    withPain: new Set(
      rows.filter((r) => r.feedback?.has_pain && ["submitted", "analyzed"].includes(r.feedback.status)).map((r) => r.studentId),
    ).size,
    awaitingRenewal: rows.filter((r) => r.feedback && ["submitted", "analyzed"].includes(r.feedback.status) && !r.feedback.next_plan_id).length,
    avgSatisfaction: sats.length ? sats.reduce((a, b) => a + b, 0) / sats.length : null,
  };
}
