import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle, ArrowDownCircle, ArrowUpCircle, CalendarDays, Car, CreditCard, Goal, Landmark,
  ListChecks, PiggyBank, Receipt, Scale, Wallet,
} from "lucide-react";
import { requireFamily, canAccess } from "@/lib/dal";
import { resolvePeriod, todayISO, formatDate, formatDateTime, monthRange } from "@/lib/dates";
import type { DashboardSummary } from "@/lib/types";
import { ACCOUNT_TYPE_LABEL } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Kpi } from "@/components/dashboard/kpi";
import { PeriodPicker } from "@/components/dashboard/period-picker";
import { MonthlyChart, CategoryBars, ProgressBar } from "@/components/dashboard/charts";
import { QuickActionsGrid } from "@/components/layout/quick-add";
import { Amount, HideValuesButton } from "@/components/layout/ui-prefs";
import { buildInsights } from "@/lib/insights";

export const metadata: Metadata = { title: "Início" };

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-zinc-500">{children}</p>;
}

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const sp = (await searchParams) as Record<string, string | undefined>;
  const { supabase, family, member } = await requireFamily();
  const period = resolvePeriod(sp);
  const today = todayISO();

  if (!canAccess(member, "finance")) {
    return (
      <div>
        <h1 className="text-2xl font-bold">Olá, {member.display_name}!</h1>
        <p className="mt-2 text-zinc-500">Seu perfil não tem acesso ao módulo financeiro. Use o menu para acessar as áreas liberadas.</p>
      </div>
    );
  }

  // Mantém ocorrências recorrentes e alertas em dia (idempotente).
  await Promise.all([
    supabase.rpc("generate_recurrences", { p_family: family.id }),
    supabase.rpc("refresh_notifications", { p_family: family.id }),
  ]);

  const thisMonth = monthRange(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
  const [{ data, error }, { data: monthData }] = await Promise.all([
    supabase.rpc("dashboard_summary", { p_family: family.id, p_start: period.start, p_end: period.end }),
    supabase.rpc("dashboard_summary", { p_family: family.id, p_start: today, p_end: thisMonth.end }),
  ]);
  if (error || !data) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">Não foi possível carregar o painel: {error?.message}</p>;
  }
  const d = data as DashboardSummary;
  const rest = monthData as DashboardSummary | null;
  const n = (v: unknown) => Number(v ?? 0);

  // Projeção do saldo até o fim do mês: saldo atual + a receber - a pagar - faturas que vencem no mês.
  const invoicesThisMonth = (rest?.invoices ?? []).filter((i) => i.due_date <= thisMonth.end).reduce((s, i) => s + n(i.total) - n(i.paid), 0);
  const projection = n(d.accounts_total) + n(rest?.receivable) - n(rest?.payable) - n(rest?.overdue_total) - invoicesThisMonth;
  const insights = buildInsights(d);
  const totalExpense = d.by_category.reduce((s, c) => s + n(c.amount), 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-zinc-500">{family.name}</p>
          <h1 className="text-2xl font-bold tracking-tight">Olá, {member.display_name.split(" ")[0]}!</h1>
        </div>
        <div className="flex items-center gap-2">
          <PeriodPicker period={period} />
          <HideValuesButton className="hidden md:block" />
        </div>
      </div>

      <section aria-label="Indicadores do período" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Receitas" value={n(d.income)} previous={n(d.prev_income)} icon={ArrowUpCircle} href={`/financeiro/lancamentos?tipo=income&de=${period.start}&ate=${period.end}`} />
        <Kpi label="Despesas" value={n(d.expense)} previous={n(d.prev_expense)} goodWhenUp={false} icon={ArrowDownCircle} href={`/financeiro/lancamentos?tipo=expense&de=${period.start}&ate=${period.end}`} />
        <Kpi label="Saldo do período" value={n(d.balance)} icon={Scale} hint="Receitas − despesas (competência)" />
        <Kpi label="Saldo nas contas" value={n(d.accounts_total)} icon={Landmark} href="/financeiro/contas" hint={<>Projeção fim do mês: <Amount value={projection} /></>} />
      </section>

      <section aria-label="Obrigações" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Contas a pagar" value={n(d.payable)} icon={Receipt} hint="Pendentes com vencimento no período" href={`/financeiro/lancamentos?tipo=expense&status=pending&de=${period.start}&ate=${period.end}`} />
        <Kpi label="Contas a receber" value={n(d.receivable)} icon={PiggyBank} hint="Pendentes no período" href={`/financeiro/lancamentos?tipo=income&status=pending&de=${period.start}&ate=${period.end}`} />
        <Kpi label="Despesas vencidas" value={n(d.overdue_total)} icon={AlertTriangle} tone="danger" hint={`${d.overdue_count} em atraso`} href="/financeiro/lancamentos?status=overdue" />
        <Kpi label="Gastos com veículos" value={n(d.vehicles_month)} icon={Car} hint="Combustível, manutenção e documentação" />
      </section>

      {insights.length > 0 && (
        <section aria-label="Avisos inteligentes" className="flex flex-col gap-2">
          {insights.map((i) => (
            <div key={i.text} className={i.tone === "warning" ? "flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" : "flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900"}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {i.text}
            </div>
          ))}
        </section>
      )}

      <Card>
        <CardHeader><CardTitle>Atalhos</CardTitle></CardHeader>
        <CardContent className="py-3"><QuickActionsGrid compact /></CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>Evolução mensal (12 meses até {period.label.toLowerCase()})</CardTitle></CardHeader>
          <CardContent><MonthlyChart data={d.monthly} /></CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Despesas por categoria</CardTitle></CardHeader>
          <CardContent>
            {d.by_category.length ? <CategoryBars data={d.by_category} total={totalExpense} /> : <Empty>Nenhuma despesa no período.</Empty>}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Próximos vencimentos</CardTitle><Link href="/financeiro/lancamentos?status=pending" className="text-sm text-brand-700">Ver todos</Link></CardHeader>
          <CardContent className="py-2">
            {d.upcoming.length === 0 ? <Empty>Nada vencendo nos próximos 15 dias.</Empty> : (
              <ul className="divide-y divide-zinc-100">
                {d.upcoming.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{u.description}</p>
                      <p className="text-xs text-zinc-500">{u.due_date === today ? "Vence hoje" : formatDate(u.due_date)}</p>
                    </div>
                    <Amount value={u.kind === "income" ? n(u.amount) : -n(u.amount)} tone />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Saldos das contas</CardTitle><Link href="/financeiro/contas" className="text-sm text-brand-700">Gerenciar</Link></CardHeader>
          <CardContent className="py-2">
            {d.accounts.length === 0 ? <Empty>Cadastre suas contas para acompanhar os saldos. <Link className="text-brand-700" href="/financeiro/contas">Cadastrar</Link></Empty> : (
              <ul className="divide-y divide-zinc-100">
                {d.accounts.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2"><Wallet className="size-4 text-zinc-400" /><span className="truncate">{a.name}</span><span className="hidden text-xs text-zinc-500 xl:inline">{ACCOUNT_TYPE_LABEL[a.type]}</span></span>
                    <Amount value={n(a.balance)} tone />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle><Link href="/financeiro/cartoes" className="hover:underline">Faturas de cartão</Link></CardTitle><CreditCard className="size-4 text-zinc-400" /></CardHeader>
          <CardContent className="py-2">
            {d.invoices.length === 0 ? <Empty>Nenhuma fatura em aberto.</Empty> : (
              <ul className="divide-y divide-zinc-100">
                {d.invoices.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <div><p className="font-medium">{i.card}</p><p className="text-xs text-zinc-500">Vence {formatDate(i.due_date)}</p></div>
                    <div className="text-right"><Amount value={n(i.total) - n(i.paid)} /><br />
                      <Badge tone={i.status === "overdue" ? "danger" : i.status === "closed" ? "warning" : "neutral"}>{{ open: "Aberta", closed: "Fechada", overdue: "Vencida", paid: "Paga" }[i.status] ?? i.status}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle><Link href="/financeiro/orcamento" className="hover:underline">Orçamento do mês</Link></CardTitle></CardHeader>
          <CardContent className="py-3">
            {d.budgets.length === 0 ? <Empty>Sem orçamento definido para o período.</Empty> : (
              <ul className="flex flex-col gap-3">
                {d.budgets.map((b) => (
                  <li key={b.category} className="text-sm">
                    <div className="mb-1 flex justify-between"><span>{b.category}</span><span className="text-xs text-zinc-500"><Amount value={n(b.spent)} /> de <Amount value={n(b.planned)} /></span></div>
                    <ProgressBar value={n(b.spent)} max={n(b.planned)} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Metas financeiras</CardTitle><Goal className="size-4 text-zinc-400" /></CardHeader>
          <CardContent className="py-3">
            {d.goals.length === 0 ? <Empty>Nenhuma meta cadastrada (módulo de metas na Fase 5).</Empty> : (
              <ul className="flex flex-col gap-3">
                {d.goals.map((g) => (
                  <li key={g.id} className="text-sm">
                    <div className="mb-1 flex justify-between"><span>{g.name}</span><span className="text-xs text-zinc-500">{Math.round((n(g.saved) / n(g.target)) * 100)}%</span></div>
                    <ProgressBar value={n(g.saved)} max={n(g.target)} warnAt={101} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Casa e agenda</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3 py-3 text-sm">
            <div className="flex items-center gap-2">
              <ListChecks className="size-4 text-zinc-400" />
              <span>{d.tasks.pending} tarefas pendentes · {d.tasks.today} para hoje</span>
              {d.tasks.overdue > 0 && <Badge tone="danger">{d.tasks.overdue} atrasadas</Badge>}
            </div>
            <div>
              <p className="mb-1 flex items-center gap-2 text-zinc-500"><CalendarDays className="size-4 text-zinc-400" />Próximos compromissos</p>
              {d.events.length === 0 ? <Empty>Nenhum compromisso (agenda na Fase 4).</Empty> : (
                <ul className="flex flex-col gap-1">
                  {d.events.map((e) => <li key={e.id} className="flex justify-between gap-2"><span className="truncate">{e.title}</span><span className="text-xs text-zinc-500">{formatDateTime(e.starts_at)}</span></li>)}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-zinc-500">
        Valores por <b>competência</b> (data do fato, incluindo compras no cartão). Pelo <b>regime de caixa</b> no período:
        entradas <Amount value={n(d.cash_in)} /> e saídas <Amount value={n(d.cash_out)} /> (pagamentos de fatura contam aqui, não as compras).
      </p>
    </div>
  );
}
