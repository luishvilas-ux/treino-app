import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { feedMissing } from "@/lib/feed";
import { goalProgress, type GoalProgress } from "@/lib/goals";
import { weekStart } from "@/lib/progress/core";
import { todayBR } from "@/lib/utils";
import type { ChallengeRow, Database } from "@/lib/database.types";

type Supabase = Awaited<ReturnType<typeof createClient>>;
export type Challenge = Database["public"]["Tables"]["feed_challenges"]["Row"];

/** Metas com o progresso atual. "unavailable" = migração 009 ainda não aplicada. */
export async function getGoals(supabase: Supabase, userId: string): Promise<"unavailable" | GoalProgress[]> {
  const { data: goals, error } = await supabase
    .from("student_goals")
    .select("id, kind, target, exercise_id, exercise_name")
    .eq("student_id", userId)
    .order("created_at");
  if (error) return feedMissing(error.code) ? "unavailable" : [];
  if (!goals?.length) return [];

  // Semana de segunda a domingo, no fuso de Brasília (sem horário de verão desde 2019).
  const since = `${weekStart(todayBR())}T00:00:00-03:00`;
  const exerciseIds = goals.map((g) => g.exercise_id).filter(Boolean) as string[];
  const [{ count }, { data: sets }] = await Promise.all([
    supabase
      .from("workout_logs")
      .select("id", { count: "exact", head: true })
      .eq("student_id", userId)
      .gte("finished_at", since),
    exerciseIds.length
      ? supabase
          .from("set_logs")
          .select("exercise_id, load_kg, log:workout_logs!inner(student_id)")
          .eq("log.student_id", userId)
          .in("exercise_id", exerciseIds)
          .eq("completed", true)
          .not("load_kg", "is", null)
          .order("load_kg", { ascending: false })
          .limit(500)
      : Promise.resolve({ data: [] as { exercise_id: string | null; load_kg: number | null }[] }),
  ]);
  const bestLoads = new Map<string, number>();
  for (const s of sets ?? []) {
    if (s.exercise_id && s.load_kg != null) bestLoads.set(s.exercise_id, Math.max(bestLoads.get(s.exercise_id) ?? 0, Number(s.load_kg)));
  }
  return goals.map((g) => goalProgress(g, { weekCount: count ?? 0, bestLoads }));
}

/** Exercícios das fichas ativas da pessoa (para escolher a meta de carga). */
export async function getGoalExerciseOptions(supabase: Supabase, userId: string) {
  const { data } = await supabase
    .from("workout_plans")
    .select("sessions:workout_sessions(exercises:session_exercises(exercise:exercises(id, name)))")
    .eq("student_id", userId)
    .eq("is_active", true);
  const map = new Map<string, string>();
  for (const plan of data ?? []) {
    for (const s of plan.sessions ?? []) {
      for (const e of s.exercises ?? []) {
        const ex = Array.isArray(e.exercise) ? e.exercise[0] : e.exercise;
        if (ex) map.set(ex.id, ex.name);
      }
    }
  }
  return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

/** Desafios em andamento ou futuros da turma (mais recentes primeiro), ou "unavailable". */
export async function getChallenges(supabase: Supabase): Promise<"unavailable" | Challenge[]> {
  const { data, error } = await supabase
    .from("feed_challenges")
    .select("*")
    .gte("ends_on", todayBR())
    .order("ends_on")
    .limit(5);
  if (error) return feedMissing(error.code) ? "unavailable" : [];
  return data ?? [];
}

export async function getChallengeBoard(supabase: Supabase, id: string): Promise<ChallengeRow[]> {
  const { data, error } = await supabase.rpc("challenge_board", { p_challenge: id });
  if (error) return [];
  return data ?? [];
}
