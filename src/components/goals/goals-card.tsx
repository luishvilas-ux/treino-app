import "server-only";
import Link from "next/link";
import { ChevronRight, Target } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { getGoals } from "@/lib/goals-data";
import { Card } from "@/components/ui/card";
import { ProgressRing } from "@/components/goals/progress-ring";

/** Início: metas com anel de progresso (ou convite para criar a primeira). */
export async function GoalsCard() {
  const { profile, supabase } = await requireAthlete();
  const goals = await getGoals(supabase, profile.id);
  if (goals === "unavailable") return null;

  if (!goals.length) {
    return (
      <Link href="/aluno/metas" className="block">
        <Card className="flex items-center gap-3 p-4 transition-colors hover:bg-zinc-50">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Target className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Defina uma meta</p>
            <p className="text-sm text-zinc-500">Ex.: treinar 3× por semana ou 60 kg no supino.</p>
          </div>
          <ChevronRight className="size-5 text-zinc-400" />
        </Card>
      </Link>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Suas metas</h2>
        <Link href="/aluno/metas" className="text-sm font-medium text-brand-700">
          Editar
        </Link>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-3">
        {goals.map((g) => (
          <li key={g.id} className="flex flex-col items-center gap-2 rounded-xl bg-zinc-50 p-3 text-center">
            <ProgressRing ratio={g.ratio} label={g.value} done={g.done} />
            <div>
              <p className="text-sm leading-snug font-medium">{g.title}</p>
              <p className="mt-0.5 text-xs text-zinc-500">{g.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
