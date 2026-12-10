import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { FileBarChart, Flame, Trophy } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { getProgress } from "@/lib/progress/data";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { cn, formatDate, formatKg, plural, todayBR } from "@/lib/utils";

export const metadata: Metadata = { title: "Conquistas" };

export default function AchievementsPage() {
  return (
    <div>
      <PageHeader
        backHref="/aluno"
        title="Conquistas"
        description="Sua constância e seus recordes de carga."
        actions={
          <Link href="/aluno/relatorio" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <FileBarChart /> Relatório do mês
          </Link>
        }
      />
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <Achievements />
      </Suspense>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <Card className="p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-2xl font-bold tabular-nums text-zinc-900">{value}</p>
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
    </Card>
  );
}

async function Achievements() {
  const { profile, supabase } = await requireAthlete();
  const p = await getProgress(supabase, profile.id, todayBR());
  const earned = p.badges.filter((b) => b.earned).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Treinos concluídos" value={p.workouts} />
        <Stat
          label="Semanas seguidas"
          value={
            <span className="inline-flex items-center gap-1">
              {p.streak.current > 0 && <Flame className="size-5 text-orange-500" />}
              {p.streak.current}
            </span>
          }
          hint={
            p.streak.current > 0 && !p.streak.trainedThisWeek
              ? "Treine esta semana para manter!"
              : `Melhor: ${plural(p.streak.best, "semana", "semanas")}`
          }
        />
        <Stat label="Recordes de carga" value={p.records.length} />
        <Stat label="Medalhas" value={`${earned}/${p.badges.length}`} />
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Medalhas</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {p.badges.map((b) => (
            <Card key={b.key} className={cn("flex flex-col gap-1 p-3", !b.earned && "bg-zinc-50")}>
              <span className={cn("text-3xl", !b.earned && "opacity-30 grayscale")} aria-hidden>
                {b.emoji}
              </span>
              <p className={cn("font-medium", !b.earned && "text-zinc-500")}>{b.title}</p>
              <p className="text-xs text-zinc-500">{b.description}</p>
              {b.earned ? (
                <p className="text-xs font-medium text-brand-700">✓ Conquistada</p>
              ) : (
                <div
                  className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-200"
                  role="progressbar"
                  aria-valuenow={Math.round(b.progress * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Progresso: ${Math.round(b.progress * 100)}%`}
                >
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${b.progress * 100}%` }} />
                </div>
              )}
            </Card>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Recordes recentes</h2>
        {p.records.length === 0 ? (
          <Card className="p-4 text-sm text-zinc-500">
            Quando você usar uma carga maior que a sua melhor marca em um exercício, o recorde aparece aqui.
          </Card>
        ) : (
          <Card className="divide-y divide-zinc-100">
            {p.records.slice(0, 15).map((r) => (
              <div key={`${r.exerciseId}-${r.date}`} className="flex items-center gap-3 px-4 py-3">
                <Trophy className="size-5 shrink-0 text-amber-500" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.exerciseName}</p>
                  <p className="text-sm text-zinc-500">
                    {formatDate(r.date)} · antes {formatKg(r.previous)}
                  </p>
                </div>
                <p className="font-semibold tabular-nums text-brand-700">{formatKg(r.load)}</p>
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
