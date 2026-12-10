import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, Medal, UserX } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { parseMonth } from "@/components/progress/monthly-report";
import { monthLabel, monthRange, shiftMonthStr, studioMonth } from "@/lib/progress/core";
import { formatMoney, monthStart, paymentStatus } from "@/lib/billing";
import { cn, formatDate, plural, toBRDate, todayBR } from "@/lib/utils";

export const metadata: Metadata = { title: "Painel do mês" };

export default function StudioPage({ searchParams }: PageProps<"/treinador/painel">) {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader backHref="/treinador" backLabel="Início" title="Painel do mês" description="Todos os seus alunos juntos: treinos, frequência e mensalidades." />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <Card className="p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-2xl font-bold tabular-nums text-zinc-900">{value}</p>
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
    </Card>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, profile } = await requireTrainer();
  const today = todayBR();
  const current = today.slice(0, 7);
  const month = parseMonth((await searchParams).mes, current);
  const { start, end } = monthRange(month);
  // Histórico de até 1 ano antes do mês, para o "último treino" de quem sumiu.
  const since = monthRange(shiftMonthStr(month, -12)).start;

  const [{ data: students }, { data: logs }, { data: billing }, { data: payments }, feedbackRes] = await Promise.all([
    supabase.from("profiles").select("id, full_name, is_active, created_at").eq("role", "student"),
    supabase
      .from("workout_logs")
      .select("student_id, finished_at, perceived_effort")
      .neq("student_id", profile.id) // treinos pessoais do treinador não entram
      .not("finished_at", "is", null)
      .gte("finished_at", `${since}T00:00:00-03:00`)
      .lte("finished_at", `${end}T23:59:59-03:00`)
      .limit(20000),
    supabase.from("student_billing").select("student_id, monthly_fee, due_day, active"),
    supabase.from("payments").select("student_id, amount").eq("reference_month", monthStart(month)),
    supabase
      .from("plan_feedbacks")
      .select("satisfaction, submitted_at")
      .gte("submitted_at", `${start}T00:00:00-03:00`)
      .lte("submitted_at", `${end}T23:59:59-03:00`),
  ]);

  const m = studioMonth({
    month,
    today,
    students: (students ?? []).map((s) => ({ id: s.id, name: s.full_name || "Aluno", active: s.is_active, createdAt: s.created_at })),
    workouts: (logs ?? []).map((l) => ({ studentId: l.student_id, date: toBRDate(l.finished_at!), effort: l.perceived_effort })),
  });

  // Mensalidades do mês (alunos ativos com cobrança configurada).
  let received = 0;
  let pending = 0;
  let late = 0;
  let configured = 0;
  for (const s of (students ?? []).filter((x) => x.is_active)) {
    const b = billing?.find((x) => x.student_id === s.id && x.active);
    const p = payments?.find((x) => x.student_id === s.id);
    if (b) configured++;
    const status = paymentStatus({ hasBilling: !!b, paid: !!p, month, dueDay: b?.due_day ?? 28 });
    if (status === "paid") received += Number(p?.amount ?? 0);
    if (status === "open" || status === "late") pending += Number(b?.monthly_fee ?? 0);
    if (status === "late") late++;
  }

  // Satisfação média dos feedbacks do mês (módulo opcional).
  const sats = (feedbackRes.error ? [] : (feedbackRes.data ?? [])).map((f) => f.satisfaction).filter((n): n is number => n != null);
  const satisfaction = sats.length ? Math.round((sats.reduce((a, b) => a + b, 0) / sats.length) * 10) / 10 : null;

  const diff = m.workouts - m.previousMonthWorkouts;
  const maxWeek = Math.max(1, ...m.weeks.map((w) => w.count));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/treinador/painel?mes=${shiftMonthStr(month, -1)}`} className={buttonVariants({ variant: "ghost", size: "sm", className: "shrink-0" })} aria-label="Mês anterior">
          <ChevronLeft /> {monthLabel(shiftMonthStr(month, -1)).slice(0, 3)}
        </Link>
        <p className="min-w-0 flex-1 text-center font-semibold">{capitalize(monthLabel(month))}</p>
        {month < current ? (
          <Link href={`/treinador/painel?mes=${shiftMonthStr(month, 1)}`} className={buttonVariants({ variant: "ghost", size: "sm", className: "shrink-0" })} aria-label="Próximo mês">
            {monthLabel(shiftMonthStr(month, 1)).slice(0, 3)} <ChevronRight />
          </Link>
        ) : (
          <span className="w-16 shrink-0" />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat
          label="Treinos concluídos"
          value={m.workouts}
          hint={
            <span className={cn(diff > 0 && "text-brand-700", diff < 0 && "text-amber-700")}>
              {diff === 0 ? "igual ao" : diff > 0 ? `+${diff} vs.` : `−${-diff} vs.`} mês anterior
            </span>
          }
        />
        <Stat label="Alunos que treinaram" value={m.studentsWhoTrained} hint={`de ${plural(m.activeStudents, "aluno ativo", "alunos ativos")}`} />
        <Stat label="Média por aluno" value={num(m.avgPerStudent)} hint="treinos no mês" />
        <Stat
          label={satisfaction != null ? "Satisfação média" : "Esforço médio"}
          value={satisfaction != null ? `${num(satisfaction)}/5` : m.avgEffort != null ? `${num(m.avgEffort)}/10` : "—"}
          hint={satisfaction != null ? plural(sats.length, "feedback", "feedbacks") : undefined}
        />
      </div>

      <Card className="p-4">
        <p className="mb-3 text-sm font-semibold">Treinos por semana</p>
        <div className="flex h-36 items-end gap-2" role="list">
          {m.weeks.map((w) => (
            <div key={w.start} role="listitem" className="flex h-full flex-1 flex-col items-center justify-end gap-1" aria-label={`${formatDate(w.start)} a ${formatDate(w.end)}: ${w.count} treinos`}>
              <span className={cn("text-sm font-semibold tabular-nums", w.future ? "text-zinc-300" : "text-zinc-800")}>
                {w.future ? "" : w.count}
              </span>
              <div
                className={cn("w-full max-w-14 rounded-t", w.future ? "bg-zinc-100" : "bg-brand-500")}
                style={{ height: `${w.future ? 4 : Math.max(4, (w.count / maxWeek) * 100)}%` }}
              />
              <span className="text-[11px] whitespace-nowrap text-zinc-500 tabular-nums">
                {Number(w.start.slice(8))}–{Number(w.end.slice(8))}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold">Mensalidades</p>
          <Link href={`/treinador/financeiro?mes=${month}`} className="text-sm text-brand-700">
            Ver detalhes
          </Link>
        </div>
        {configured === 0 ? (
          <p className="text-sm text-zinc-500">Nenhuma mensalidade configurada ainda.</p>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-zinc-500">Recebido</p>
              <p className="text-lg font-bold text-brand-700 tabular-nums">{formatMoney(received)}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">A receber</p>
              <p className="text-lg font-bold tabular-nums">{formatMoney(pending)}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Atrasadas</p>
              <p className={cn("text-lg font-bold tabular-nums", late > 0 && "text-red-700")}>{late}</p>
            </div>
          </div>
        )}
      </Card>

      <div className="grid gap-5 sm:grid-cols-2">
        <section className="flex flex-col gap-2">
          <h2 className="flex items-center gap-1.5 font-semibold">
            <Medal className="size-4 text-amber-500" /> Mais assíduos
          </h2>
          {m.ranking.length === 0 ? (
            <Card className="p-4 text-sm text-zinc-500">Nenhum treino concluído neste mês.</Card>
          ) : (
            <Card className="divide-y divide-zinc-100">
              {m.ranking.map((r, i) => (
                <Link key={r.id} href={`/treinador/alunos/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-zinc-50">
                  <span className="w-5 text-sm font-semibold text-zinc-400 tabular-nums">{i + 1}º</span>
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="text-sm text-zinc-600 tabular-nums">{plural(r.count, "treino", "treinos")}</span>
                </Link>
              ))}
            </Card>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="flex items-center gap-1.5 font-semibold">
            <UserX className="size-4 text-zinc-500" /> Não treinaram no mês
          </h2>
          {m.missing.length === 0 ? (
            <Card className="p-4 text-sm text-zinc-500">Todos os alunos ativos treinaram. 🎉</Card>
          ) : (
            <Card className="divide-y divide-zinc-100">
              {m.missing.slice(0, 10).map((s) => (
                <Link key={s.id} href={`/treinador/alunos/${s.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-zinc-50">
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  <span className="text-sm text-zinc-500">{s.lastDate ? `último: ${formatDate(s.lastDate)}` : "nunca treinou"}</span>
                </Link>
              ))}
              {m.missing.length > 10 && <p className="px-4 py-2.5 text-sm text-zinc-500">e mais {m.missing.length - 10}</p>}
            </Card>
          )}
        </section>
      </div>

      {m.newStudents > 0 && (
        <p className="text-sm text-zinc-500">{plural(m.newStudents, "aluno novo cadastrado", "alunos novos cadastrados")} neste mês.</p>
      )}
    </div>
  );
}
