import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CheckCheck, History, Play } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { getLastLoads, getLoadSuggestions, getSessionWithExercises, ownedSession } from "@/lib/student-data";
import { LoadSuggestionNote } from "@/components/workout/load-suggestion";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { VideoButton } from "@/components/workout/video-button";
import { GroupBanner, TechniqueHint, groupCardClass } from "@/components/workout/technique-info";
import { computeGroups } from "@/lib/techniques";
import { cn, formatKg, formatReps, formatRest, plural } from "@/lib/utils";
import { quickCompleteWorkout, startWorkout } from "../../actions";

export const metadata: Metadata = { title: "Treino" };

export default function SessionPreviewPage({ params }: PageProps<"/aluno/treino/[sessionId]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <SessionPreview params={params} />
    </Suspense>
  );
}

async function SessionPreview({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const { profile, supabase } = await requireAthlete();
  const session = await getSessionWithExercises(supabase, sessionId);
  if (!ownedSession(session, profile.id)) notFound();

  const [lastLoads, suggestions] = await Promise.all([
    getLastLoads(
      supabase,
      profile.id,
      session.exercises.map((e) => e.exercise?.id).filter(Boolean) as string[],
    ),
    getLoadSuggestions(
      supabase,
      profile.id,
      session.exercises.map((e) => ({ exerciseId: e.exercise?.id ?? null, sets: e.sets, repsMin: e.reps_min, repsMax: e.reps_max })),
    ),
  ]);
  const totalSets = session.exercises.reduce((n, e) => n + e.sets, 0);
  const groups = computeGroups(session.exercises);

  return (
    <>
      <PageHeader
        backHref="/aluno"
        backLabel="Treinos"
        title={session.name}
        description={
          <>
            {session.description && <span className="block">{session.description}</span>}
            {plural(session.exercises.length, "exercício", "exercícios")} · {plural(totalSets, "série", "séries")}
          </>
        }
      />

      <ol className="flex flex-col gap-3">
        {session.exercises.map((item, i) => {
          const ex = item.exercise;
          const last = ex ? lastLoads.get(ex.id) : undefined;
          const group = groups[i];
          return (
            <li key={item.id} className={group && !group.isLast ? "-mb-1.5" : undefined}>
              <Card className={cn("p-4", groupCardClass(group))}>
                <GroupBanner group={group} className="mb-2" />
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-bold text-white dark:text-zinc-50">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{ex?.name ?? "Exercício"}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge tone="info">
                        {item.sets} × {formatReps(item.reps_min, item.reps_max)}
                      </Badge>
                      {group && !group.isLast ? (
                        <Badge>Sem descanso</Badge>
                      ) : (
                        <Badge>Descanso {formatRest(item.rest_seconds)}</Badge>
                      )}
                      {item.suggested_load_kg !== null && <Badge>Sugerido {formatKg(item.suggested_load_kg)}</Badge>}
                    </div>
                    {last && (
                      <p className="mt-2 flex items-center gap-1 text-sm text-zinc-600">
                        <History className="size-3.5" /> Último: <strong>{formatKg(last.load_kg)}</strong>
                        {last.reps_done ? ` × ${last.reps_done}` : ""}
                      </p>
                    )}
                    <LoadSuggestionNote suggestion={ex ? suggestions.get(ex.id) : null} className="mt-2" />
                    <TechniqueHint technique={item.technique} group={group} className="mt-2" />
                    {item.notes && <p className="mt-1 text-sm text-zinc-500 italic">{item.notes}</p>}
                    {ex && <VideoButton url={ex.video_url} title={ex.name} tips={ex.execution_tips} className="mt-2" />}
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      {session.exercises.length > 0 && (
        <ActionForm
          action={quickCompleteWorkout.bind(null, session.id)}
          confirm="Marcar este treino como feito hoje, sem anotar as cargas?"
          className="mt-4 flex flex-col items-center gap-1 text-center"
        >
          <SubmitButton variant="outline" pendingText="Salvando...">
            <CheckCheck /> Já fiz este treino
          </SubmitButton>
          <p className="text-xs text-zinc-500">Marca como feito sem registrar as cargas.</p>
        </ActionForm>
      )}

      {session.exercises.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 px-4">
          <ActionForm action={startWorkout.bind(null, session.id)} className="mx-auto max-w-lg">
            <SubmitButton size="lg" className="h-14 w-full text-base shadow-lg" pendingText="Iniciando...">
              <Play /> Iniciar treino
            </SubmitButton>
          </ActionForm>
        </div>
      )}
      <div className="h-20" />
    </>
  );
}
