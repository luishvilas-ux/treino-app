import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight, History } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { daysAgoIso, formatDateTime, formatDuration } from "@/lib/utils";
import { TrainingCalendar } from "@/components/workout/training-calendar";
import { getReactionsFor } from "@/lib/reactions";

export const metadata: Metadata = { title: "Histórico" };

export default function HistoryPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Histórico</h1>
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <HistoryList />
      </Suspense>
    </div>
  );
}

async function HistoryList() {
  const { profile, supabase } = await requireAthlete();
  const { data: logs } = await supabase
    .from("workout_logs")
    .select(
      "id, session_name, started_at, finished_at, perceived_effort, sets:set_logs(completed)",
    )
    .eq("student_id", profile.id)
    .not("finished_at", "is", null)
    .order("started_at", { ascending: false })
    .limit(100);
  const { data: days } = await supabase
    .from("workout_logs")
    .select("finished_at")
    .eq("student_id", profile.id)
    .not("finished_at", "is", null)
    .gte("finished_at", daysAgoIso(400))
    .limit(2000);

  const reactions = await getReactionsFor(supabase, (logs ?? []).map((l) => l.id));

  if (!logs?.length) {
    return (
      <EmptyState
        icon={History}
        title="Nenhum treino concluído ainda"
        description="Quando você finalizar um treino, ele aparece aqui."
      />
    );
  }

  return (
    <>
      <TrainingCalendar
        finishedAt={(days ?? []).map((d) => d.finished_at!).filter(Boolean)}
      />
      <Card className="divide-y divide-zinc-100">
        {logs.map((log) => {
          const done = (log.sets ?? []).filter((s) => s.completed).length;
          return (
            <Link
              key={log.id}
              href={`/aluno/historico/${log.id}`}
              className="flex items-center gap-3 p-4 hover:bg-zinc-50"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{log.session_name || "Treino"}</p>
                <p className="text-sm text-zinc-500">
                  {formatDateTime(log.started_at)} ·{" "}
                  {formatDuration(log.started_at, log.finished_at)} · {done}{" "}
                  séries
                </p>
              </div>
              {reactions.has(log.id) && (
                <span className="text-lg" title="Recado do treinador" aria-label="Tem recado do treinador">
                  {reactions.get(log.id)!.emoji ?? "💬"}
                </span>
              )}
              {log.perceived_effort && (
                <Badge>Esforço {log.perceived_effort}</Badge>
              )}
              <ChevronRight className="size-4 text-zinc-400" />
            </Link>
          );
        })}
      </Card>
    </>
  );
}
