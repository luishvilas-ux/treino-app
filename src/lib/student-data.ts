import "server-only";
import type { requireStudent } from "@/lib/dal";

type Supabase = Awaited<ReturnType<typeof requireStudent>>["supabase"];

export type LastLoad = { load_kg: number; reps_done: number | null; performed_at: string };

/** Último peso usado pelo aluno em cada exercício (só treinos finalizados). */
export async function getLastLoads(supabase: Supabase, studentId: string, exerciseIds: string[]) {
  const map = new Map<string, LastLoad>();
  if (exerciseIds.length === 0) return map;
  const { data } = await supabase
    .from("last_exercise_loads")
    .select("exercise_id, load_kg, reps_done, performed_at")
    .eq("student_id", studentId)
    .in("exercise_id", exerciseIds);
  for (const row of data ?? []) map.set(row.exercise_id, row);
  return map;
}

/** Sessão com exercícios ordenados (o RLS só devolve sessões de fichas ativas do aluno). */
export async function getSessionWithExercises(supabase: Supabase, sessionId: string) {
  const { data } = await supabase
    .from("workout_sessions")
    .select(
      `id, name, description,
       plan:workout_plans(id, name),
       exercises:session_exercises(*,
         exercise:exercises(id, name, muscle_group, video_url, execution_tips))`,
    )
    .eq("id", sessionId)
    .maybeSingle();
  if (!data) return null;
  return { ...data, exercises: [...data.exercises].sort((a, b) => a.position - b.position) };
}

export type LoadSuggestion = { from: number; to: number; reps: number };

/** Quanto sugerir de aumento, de acordo com a carga atual. */
function loadStep(load: number) {
  if (load < 12) return 1;
  if (load < 60) return 2;
  return 5;
}

/**
 * Sugestão de aumento de carga: no último treino o aluno fez TODAS as séries
 * prescritas com a carga máxima, atingindo o topo da faixa de repetições, e não
 * marcou esforço alto (RPE ≤ 8). Aí sugerimos subir um pouco na próxima vez.
 */
export async function getLoadSuggestions(
  supabase: Supabase,
  studentId: string,
  items: { exerciseId: string | null; sets: number; repsMin: number; repsMax: number | null }[],
) {
  const result = new Map<string, LoadSuggestion>();
  const ids = items.map((i) => i.exerciseId).filter(Boolean) as string[];
  if (!ids.length) return result;

  const { data: last } = await supabase
    .from("last_exercise_loads")
    .select("exercise_id, workout_log_id")
    .eq("student_id", studentId)
    .in("exercise_id", ids);
  if (!last?.length) return result;
  const logIds = [...new Set(last.map((l) => l.workout_log_id))];

  const [{ data: sets }, { data: logs }] = await Promise.all([
    supabase
      .from("set_logs")
      .select("workout_log_id, exercise_id, load_kg, reps_done, completed")
      .in("workout_log_id", logIds)
      .in("exercise_id", ids),
    supabase.from("workout_logs").select("id, perceived_effort").in("id", logIds),
  ]);
  const effort = new Map((logs ?? []).map((l) => [l.id, l.perceived_effort]));

  for (const item of items) {
    if (!item.exerciseId) continue;
    const logId = last.find((l) => l.exercise_id === item.exerciseId)?.workout_log_id;
    if (!logId) continue;
    const rpe = effort.get(logId);
    if (rpe !== null && rpe !== undefined && rpe > 8) continue;
    const done = (sets ?? []).filter(
      (s) => s.workout_log_id === logId && s.exercise_id === item.exerciseId && s.completed && s.load_kg !== null,
    );
    if (done.length < item.sets) continue;
    const top = Math.max(...done.map((s) => Number(s.load_kg)));
    if (top <= 0) continue;
    const atTop = done.filter((s) => Number(s.load_kg) === top);
    const target = item.repsMax ?? item.repsMin;
    // Todas as séries feitas na carga máxima chegaram ao topo da faixa, e foram pelo menos as séries prescritas.
    if (atTop.length < item.sets || !atTop.every((s) => (s.reps_done ?? 0) >= target)) continue;
    result.set(item.exerciseId, { from: top, to: top + loadStep(top), reps: target });
  }
  return result;
}

/** Maior carga já feita em cada exercício (séries concluídas), sem contar o treino atual. */
export async function getBestLoads(supabase: Supabase, exerciseIds: string[], excludeLogId: string) {
  const map = new Map<string, number>();
  if (exerciseIds.length === 0) return map;
  const { data } = await supabase
    .from("set_logs")
    .select("exercise_id, load_kg")
    .in("exercise_id", exerciseIds)
    .eq("completed", true)
    .neq("workout_log_id", excludeLogId)
    .not("load_kg", "is", null)
    .order("load_kg", { ascending: false })
    .limit(2000);
  for (const row of data ?? []) {
    if (row.exercise_id && row.load_kg != null) map.set(row.exercise_id, Math.max(map.get(row.exercise_id) ?? 0, Number(row.load_kg)));
  }
  return map;
}
