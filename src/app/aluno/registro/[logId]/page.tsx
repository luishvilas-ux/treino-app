import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { requireAthlete } from "@/lib/dal";
import { getLastLoads, getLoadSuggestions, getSessionWithExercises, getBestLoads, getRecentLoads, ownedSession } from "@/lib/student-data";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { WorkoutSkeleton } from "@/components/ui/skeleton";
import { computeGroups } from "@/lib/techniques";
import { WorkoutLogger, type LoggerExercise } from "./workout-logger";

export const metadata: Metadata = { title: "Treinando" };

export default function WorkoutLogPage({ params }: PageProps<"/aluno/registro/[logId]">) {
  return (
    <Suspense fallback={<WorkoutSkeleton />}>
      <WorkoutLogLoader params={params} />
    </Suspense>
  );
}

async function WorkoutLogLoader({ params }: { params: Promise<{ logId: string }> }) {
  const { logId } = await params;
  const { profile, supabase } = await requireAthlete();

  const { data: log } = await supabase
    .from("workout_logs")
    .select("id, session_id, session_name, started_at, finished_at")
    .eq("id", logId)
    .eq("student_id", profile.id)
    .maybeSingle();
  if (!log) notFound();
  if (log.finished_at) redirect(`/aluno/historico/${log.id}`);

  const found = log.session_id ? await getSessionWithExercises(supabase, log.session_id) : null;
  const session = ownedSession(found, profile.id) ? found : null;
  if (!session) {
    return (
      <Card className="p-6 text-center">
        <p className="font-medium">Este treino não está mais disponível</p>
        <p className="mt-1 text-sm text-zinc-500">A ficha pode ter sido alterada ou desativada pelo seu treinador.</p>
        <Link href="/aluno" className={buttonVariants({ className: "mt-4" })}>
          Voltar aos treinos
        </Link>
      </Card>
    );
  }

  const exerciseIds = session.exercises.map((e) => e.exercise?.id).filter(Boolean) as string[];
  const [{ data: savedSets }, lastLoads, suggestions, bestLoads, recentLoads] = await Promise.all([
    supabase
      .from("set_logs")
      .select("session_exercise_id, set_number, load_kg, reps_done, completed")
      .eq("workout_log_id", log.id),
    getLastLoads(supabase, profile.id, session.exercises.map((e) => e.exercise?.id).filter(Boolean) as string[]),
    getLoadSuggestions(
      supabase,
      profile.id,
      session.exercises.map((e) => ({ exerciseId: e.exercise?.id ?? null, sets: e.sets, repsMin: e.reps_min, repsMax: e.reps_max })),
    ),
    getBestLoads(supabase, profile.id, exerciseIds, log.id),
    getRecentLoads(supabase, profile.id, exerciseIds, log.id),
  ]);

  const groups = computeGroups(session.exercises);
  const exercises: LoggerExercise[] = session.exercises.map((item, index) => {
    const last = item.exercise ? lastLoads.get(item.exercise.id) : undefined;
    const saved = (savedSets ?? []).filter((s) => s.session_exercise_id === item.id);
    const setCount = Math.max(item.sets, ...saved.map((s) => s.set_number));
    return {
      id: item.id,
      name: item.exercise?.name ?? "Exercício",
      muscleGroup: item.exercise?.muscle_group ?? null,
      videoUrl: item.exercise?.video_url ?? null,
      tips: item.exercise?.execution_tips ?? null,
      notes: item.notes,
      technique: item.technique,
      group: groups[index],
      sets: item.sets,
      repsMin: item.reps_min,
      repsMax: item.reps_max,
      restSeconds: item.rest_seconds,
      suggestedLoad: item.suggested_load_kg,
      suggestion: (item.exercise && suggestions.get(item.exercise.id)) || null,
      lastLoad: last ? { load: last.load_kg, reps: last.reps_done } : null,
      exerciseId: item.exercise?.id ?? null,
      bestLoad: (item.exercise && bestLoads.get(item.exercise.id)) ?? null,
      recent: (item.exercise && recentLoads.get(item.exercise.id)) || [],
      savedSets: Array.from({ length: setCount }, (_, i) => {
        const s = saved.find((x) => x.set_number === i + 1);
        return s ? { load: s.load_kg, reps: s.reps_done, completed: s.completed } : null;
      }),
    };
  });

  return (
    <WorkoutLogger
      logId={log.id}
      sessionName={log.session_name || session.name}
      startedAt={log.started_at}
      exercises={exercises}
    />
  );
}
