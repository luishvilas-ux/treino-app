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
       exercises:session_exercises(id, position, sets, reps_min, reps_max, rest_seconds, suggested_load_kg, notes, technique,
         exercise:exercises(id, name, muscle_group, video_url, execution_tips))`,
    )
    .eq("id", sessionId)
    .maybeSingle();
  if (!data) return null;
  return { ...data, exercises: [...data.exercises].sort((a, b) => a.position - b.position) };
}
