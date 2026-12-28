import "server-only";
import type { requireStudent } from "@/lib/dal";
import { loadAdvice, type LoadAdvice } from "@/lib/progress/load-advice";
import type { RecentLoad } from "@/lib/workout/trend";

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

/**
 * Sessão com exercícios ordenados (o RLS só devolve sessões de fichas ativas do aluno).
 * Para o treinador treinando, use `ownedSession` para conferir que a ficha é dele, para ele.
 */
export async function getSessionWithExercises(supabase: Supabase, sessionId: string) {
  const { data } = await supabase
    .from("workout_sessions")
    .select(
      `id, name, description,
       plan:workout_plans(id, name, student_id, is_active),
       exercises:session_exercises(*,
         exercise:exercises(id, name, muscle_group, video_url, execution_tips))`,
    )
    .eq("id", sessionId)
    .maybeSingle();
  if (!data) return null;
  return { ...data, exercises: [...data.exercises].sort((a, b) => a.position - b.position) };
}

export type LoadSuggestion = LoadAdvice;

/**
 * Ajuste de carga de cada exercício a partir do último treino em que ele foi feito
 * (subir, manter ou baixar). Regras em lib/progress/load-advice.ts.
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
    const advice = loadAdvice({
      sets: (sets ?? [])
        .filter((s) => s.workout_log_id === logId && s.exercise_id === item.exerciseId)
        .map((s) => ({ load: s.load_kg == null ? null : Number(s.load_kg), reps: s.reps_done, completed: s.completed })),
      prescribedSets: item.sets,
      repsMin: item.repsMin,
      repsMax: item.repsMax,
      rpe: effort.get(logId) ?? null,
    });
    if (advice) result.set(item.exerciseId, advice);
  }
  return result;
}

/** Maior carga já feita em cada exercício (séries concluídas), sem contar o treino atual. */
export async function getBestLoads(supabase: Supabase, studentId: string, exerciseIds: string[], excludeLogId: string) {
  const map = new Map<string, number>();
  if (exerciseIds.length === 0) return map;
  const { data } = await supabase
    .from("set_logs")
    .select("exercise_id, load_kg, log:workout_logs!inner(student_id)")
    .eq("log.student_id", studentId)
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

/** A sessão é de uma ficha ATIVA da própria pessoa? (aluno: sempre; treinador: só "Meus treinos"). */
export function ownedSession<T extends { plan: { student_id: string | null; is_active: boolean } | null }>(
  session: T | null,
  userId: string,
): session is T {
  return !!session && session.plan?.student_id === userId && session.plan.is_active;
}


/**
 * Evolução recente de cada exercício: maior carga de cada um dos últimos `limit`
 * treinos concluídos (do mais antigo para o mais novo), sem contar o treino atual.
 */
export async function getRecentLoads(
  supabase: Supabase,
  studentId: string,
  exerciseIds: string[],
  excludeLogId: string,
  limit = 8,
) {
  const map = new Map<string, RecentLoad[]>();
  if (exerciseIds.length === 0) return map;
  const { data } = await supabase
    .from("set_logs")
    .select("exercise_id, load_kg, reps_done, workout_log_id, log:workout_logs!inner(student_id, finished_at)")
    .eq("log.student_id", studentId)
    .not("log.finished_at", "is", null)
    .in("exercise_id", exerciseIds)
    .eq("completed", true)
    .neq("workout_log_id", excludeLogId)
    .not("load_kg", "is", null)
    .order("created_at", { ascending: false })
    .limit(1500);
  const byKey = new Map<string, Map<string, RecentLoad>>();
  for (const row of data ?? []) {
    const log = (Array.isArray(row.log) ? row.log[0] : row.log) as { finished_at: string | null } | null;
    if (!row.exercise_id || !log?.finished_at || row.load_kg == null) continue;
    const logs = byKey.get(row.exercise_id) ?? new Map<string, RecentLoad>();
    const load = Number(row.load_kg);
    const cur = logs.get(row.workout_log_id);
    if (!cur) logs.set(row.workout_log_id, { date: log.finished_at, load, reps: row.reps_done });
    else if (load > cur.load || (load === cur.load && (row.reps_done ?? 0) > (cur.reps ?? 0))) {
      cur.load = load;
      cur.reps = row.reps_done;
    }
    byKey.set(row.exercise_id, logs);
  }
  for (const [id, logs] of byKey) {
    const list = [...logs.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit).reverse();
    map.set(id, list);
  }
  return map;
}
