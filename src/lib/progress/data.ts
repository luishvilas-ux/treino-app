import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { toBRDate, todayBR } from "@/lib/utils";
import { monthRange, monthSummary, recordEvents, shiftMonthStr, weekStreaks, achievements, type SetRow, type WorkoutRow } from "./core";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Treinos concluídos e séries com carga de um aluno (o RLS garante o acesso). */
export async function getTrainingData(supabase: Supabase, studentId: string) {
  const [{ data: logs }, { data: sets }] = await Promise.all([
    supabase
      .from("workout_logs")
      .select("id, started_at, finished_at, perceived_effort")
      .eq("student_id", studentId)
      .not("finished_at", "is", null)
      .order("started_at", { ascending: false })
      .limit(3000),
    supabase
      .from("set_logs")
      .select("exercise_id, exercise_name, load_kg, reps_done, workout_log_id, log:workout_logs!inner(student_id, finished_at)")
      .eq("log.student_id", studentId)
      .not("log.finished_at", "is", null)
      .eq("completed", true)
      .order("created_at", { ascending: false })
      .limit(20000),
  ]);

  const workouts: WorkoutRow[] = (logs ?? []).map((l) => {
    const minutes = l.finished_at
      ? Math.round((new Date(l.finished_at).getTime() - new Date(l.started_at).getTime()) / 60000)
      : null;
    return {
      id: l.id,
      date: toBRDate(l.finished_at ?? l.started_at),
      effort: l.perceived_effort,
      // Treinos esquecidos abertos por horas distorcem a média: só conta até 4 h.
      minutes: minutes != null && minutes > 0 && minutes <= 240 ? minutes : null,
    };
  });

  const setRows: SetRow[] = [];
  for (const s of sets ?? []) {
    const log = (Array.isArray(s.log) ? s.log[0] : s.log) as { finished_at: string | null } | null;
    if (!log?.finished_at) continue;
    setRows.push({
      exerciseId: s.exercise_id,
      exerciseName: s.exercise_name,
      load: s.load_kg == null ? null : Number(s.load_kg),
      reps: s.reps_done,
      date: toBRDate(log.finished_at),
      logId: s.workout_log_id,
    });
  }
  return { workouts, sets: setRows };
}

/** Sequência, recordes e conquistas de um aluno. */
export async function getProgress(supabase: Supabase, studentId: string, today: string) {
  const { workouts, sets } = await getTrainingData(supabase, studentId);
  const streak = weekStreaks(
    workouts.map((w) => w.date),
    today,
  );
  const records = recordEvents(sets);
  return {
    workouts: workouts.length,
    streak,
    records: [...records].reverse(), // mais recente primeiro
    badges: achievements({ workouts: workouts.length, bestStreak: streak.best, records: records.length }),
  };
}

export type ReportAssessment = { measured_on: string; weight_kg: number | null; body_fat_pct: number | null; waist_cm: number | null };
export type ReportFeedback = { plan_name: string; satisfaction: number | null; progress: string | null; submitted_at: string };

/** Relatório de um mês (AAAA-MM). */
export async function getMonthlyReport(supabase: Supabase, studentId: string, month: string) {
  const { end } = monthRange(month);
  const prev = monthRange(shiftMonthStr(month, -1));
  const [{ workouts, sets }, { data: assessments }, feedbackRes] = await Promise.all([
    getTrainingData(supabase, studentId),
    supabase
      .from("body_assessments")
      .select("measured_on, weight_kg, body_fat_pct, waist_cm")
      .eq("student_id", studentId)
      .lte("measured_on", end)
      .order("measured_on", { ascending: false })
      .limit(2),
    supabase
      .from("plan_feedbacks")
      .select("plan_name, satisfaction, progress, submitted_at")
      .eq("student_id", studentId)
      .not("submitted_at", "is", null)
      .order("submitted_at", { ascending: false })
      .limit(20),
  ]);

  const summary = monthSummary({
    month,
    workouts,
    sets,
    previousMonthWorkouts: workouts.filter((w) => w.date >= prev.start && w.date <= prev.end).length,
    today: todayBR(),
  });
  // Módulo de feedback é opcional (migração 004): se a tabela não existe, simplesmente não aparece.
  const feedbacks = ((feedbackRes.error ? [] : feedbackRes.data) ?? [])
    .filter((f) => f.submitted_at && toBRDate(f.submitted_at).slice(0, 7) === month)
    .map((f) => ({ ...f, submitted_at: f.submitted_at! })) as ReportFeedback[];

  return {
    summary,
    hasAnyData: workouts.length > 0,
    assessments: (assessments ?? []) as ReportAssessment[],
    feedbacks,
  };
}
export type MonthlyReport = Awaited<ReturnType<typeof getMonthlyReport>>;
