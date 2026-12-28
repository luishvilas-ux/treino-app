import { Suspense } from "react";
import type { Metadata } from "next";
import { Target } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { getGoalExerciseOptions, getGoals } from "@/lib/goals-data";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { ProgressRing } from "@/components/goals/progress-ring";
import { DeleteGoalButton, GoalForm } from "./goal-form";

export const metadata: Metadata = { title: "Metas" };

export default function GoalsPage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Suas metas</h1>
        <p className="text-sm text-zinc-500">Até 4 metas. O progresso é atualizado sozinho a cada treino.</p>
      </div>
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Goals />
      </Suspense>
    </div>
  );
}

async function Goals() {
  const { profile, supabase, isTrainer } = await requireAthlete();
  const [goals, exercises] = await Promise.all([getGoals(supabase, profile.id), getGoalExerciseOptions(supabase, profile.id)]);

  if (goals === "unavailable") {
    return (
      <EmptyState
        icon={Target}
        title="Metas ainda não ativadas"
        description={
          isTrainer ? "Rode a migração 009 no Supabase (SQL Editor → colar → Run) para liberar as metas." : "Seu treinador ainda vai liberar as metas."
        }
      />
    );
  }

  return (
    <>
      {goals.length > 0 && (
        <ul className="flex flex-col gap-3">
          {goals.map((g) => (
            <li key={g.id}>
              <Card className="flex items-center gap-4 p-4">
                <ProgressRing ratio={g.ratio} label={g.value} done={g.done} size={64} stroke={6} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{g.title}</p>
                  <p className="text-sm text-zinc-500">{g.detail}</p>
                </div>
                <DeleteGoalButton id={g.id} title={g.title} />
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Card className="p-4">
        <h2 className="mb-3 font-semibold">Nova meta</h2>
        <GoalForm exercises={exercises} full={goals.length >= 4} />
      </Card>
    </>
  );
}
