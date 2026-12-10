import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight, Download, Plus, Repeat, Layers, Lock } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Amount } from "@/components/layout/ui-prefs";
import { PeriodPicker } from "@/components/dashboard/period-picker";
import { MarkPaidForm } from "@/components/finance/transaction-tools";
import { formatDate } from "@/lib/dates";
import { STATUS_LABEL, type Category, type Transaction } from "@/lib/types";
import { buildTxQuery, type TxFilters } from "./query";

export const metadata: Metadata = { title: "Lançamentos" };

export default async function TransactionsPage({ searchParams }: PageProps<"/financeiro/lancamentos">) {
  const f = (await searchParams) as TxFilters;
  const { supabase, family } = await requireFamily();
  const { query, period, today } = await buildTxQuery(supabase, family.id, f);
  const [{ data: rows, error }, { data: cats }, { data: accounts }, { data: members }] = await Promise.all([
    query.limit(500),
    supabase.from("categories").select("id, name, parent_id, kind").eq("family_id", family.id).order("name"),
    supabase.from("accounts").select("id, name").eq("family_id", family.id).eq("archived", false).order("name"),
    supabase.from("family_members").select("id, display_name").eq("family_id", family.id).order("display_name"),
  ]);
  const txs = (rows ?? []) as unknown as Transaction[];
  const catName = new Map((cats as Category[] | null ?? []).map((c) => [c.id, c.name]));
  const income = txs.filter((t) => t.kind === "income" && t.status !== "canceled").reduce((s, t) => s + Number(t.amount), 0);
  const expense = txs.filter((t) => t.kind !== "income" && t.status !== "canceled").reduce((s, t) => s + (t.kind === "refund" ? -1 : 1) * Number(t.amount), 0);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const back = `/financeiro/lancamentos${qs ? `?${qs}` : ""}`;

  return (
    <div>
      <PageHeader
        title="Lançamentos"
        description="Receitas e despesas de todos os módulos."
        actions={<>
          <a href={`/financeiro/lancamentos/exportar?${qs}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Download />CSV</a>
          <Link href="/financeiro/lancamentos/novo?tipo=income" className={buttonVariants({ variant: "outline", size: "sm" })}><Plus />Receita</Link>
          <Link href="/financeiro/lancamentos/novo?tipo=expense" className={buttonVariants({ size: "sm" })}><Plus />Despesa</Link>
        </>}
      />

      <div className="mb-4 flex flex-col gap-3">
        {f.status !== "overdue" && <PeriodPicker period={period} />}
        <form className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7" role="search">
          {f.mes && <input type="hidden" name="mes" value={f.mes} />}
          {f.ano && <input type="hidden" name="ano" value={f.ano} />}
          {f.de && <input type="hidden" name="de" value={f.de} />}
          {f.ate && <input type="hidden" name="ate" value={f.ate} />}
          <input name="q" defaultValue={f.q} placeholder="Buscar descrição" className="col-span-2 h-10 rounded-lg border border-zinc-300 bg-surface px-3 text-sm sm:col-span-1" />
          <select name="tipo" defaultValue={f.tipo ?? ""} aria-label="Tipo" className="h-10 rounded-lg border border-zinc-300 bg-surface px-2 text-sm">
            <option value="">Receitas e despesas</option><option value="income">Receitas</option><option value="expense">Despesas</option><option value="refund">Estornos</option>
          </select>
          <select name="status" defaultValue={f.status ?? ""} aria-label="Situação" className="h-10 rounded-lg border border-zinc-300 bg-surface px-2 text-sm">
            <option value="">Todas as situações</option><option value="pending">Pendentes</option><option value="paid">Pagas/recebidas</option><option value="overdue">Vencidas</option><option value="canceled">Canceladas</option>
          </select>
          <select name="categoria" defaultValue={f.categoria ?? ""} aria-label="Categoria" className="h-10 rounded-lg border border-zinc-300 bg-surface px-2 text-sm">
            <option value="">Todas as categorias</option>
            {(cats as Category[] | null ?? []).map((c) => <option key={c.id} value={c.id}>{c.parent_id ? `  ${catName.get(c.parent_id)} › ${c.name}` : c.name}</option>)}
          </select>
          <select name="conta" defaultValue={f.conta ?? ""} aria-label="Conta" className="h-10 rounded-lg border border-zinc-300 bg-surface px-2 text-sm">
            <option value="">Todas as contas</option>
            {(accounts ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select name="resp" defaultValue={f.resp ?? ""} aria-label="Responsável" className="h-10 rounded-lg border border-zinc-300 bg-surface px-2 text-sm">
            <option value="">Todos os integrantes</option>
            {(members ?? []).map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
          </select>
          <div className="flex gap-2">
            <select name="regime" defaultValue={f.regime ?? ""} aria-label="Regime" className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-surface px-2 text-sm">
              <option value="">Competência</option><option value="caixa">Caixa</option>
            </select>
            <button className={buttonVariants({ size: "sm", className: "h-10" })}>Filtrar</button>
          </div>
        </form>
      </div>

      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error.message}</p>}

      <div className="mb-3 flex flex-wrap gap-4 text-sm">
        <span>Receitas: <Amount value={income} className="font-semibold text-brand-700" /></span>
        <span>Despesas: <Amount value={expense} className="font-semibold text-red-700" /></span>
        <span>Resultado: <Amount value={income - expense} tone className="font-semibold" /></span>
        <span className="text-zinc-500">{txs.length} lançamento(s)</span>
      </div>

      {txs.length === 0 ? (
        <EmptyState icon={ArrowLeftRight} title="Nenhum lançamento encontrado" description="Ajuste os filtros ou registre uma receita ou despesa."
          action={<Link href="/financeiro/lancamentos/novo" className={buttonVariants()}>Novo lançamento</Link>} />
      ) : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-surface">
          {txs.map((t) => {
            const overdue = t.status === "pending" && t.due_date && t.due_date < today && !t.card_id;
            const sign = t.kind === "income" || t.kind === "refund" ? 1 : -1;
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-zinc-50">
                <Link href={`/financeiro/lancamentos/${t.id}?voltar=${encodeURIComponent(back)}`} className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate font-medium">
                    {t.visibility === "private" && <Lock className="size-3.5 text-zinc-400" aria-label="Privado" />}
                    {t.recurrence_id && <Repeat className="size-3.5 text-zinc-400" aria-label="Recorrente" />}
                    {t.installment_group_id && <Layers className="size-3.5 text-zinc-400" aria-label="Parcelado" />}
                    <span className="truncate">{t.description}</span>
                  </p>
                  <p className="text-xs text-zinc-500">
                    {catName.get(t.category_id ?? "") ?? "Sem categoria"} · {t.status === "pending" ? `vence ${formatDate(t.due_date)}` : `competência ${formatDate(t.competence_date)}`}
                    {t.source_type !== "manual" && " · automático"}
                  </p>
                </Link>
                <div className="flex items-center gap-2">
                  {overdue ? <Badge tone="danger">Vencida</Badge> : <Badge tone={t.status === "paid" ? "success" : t.status === "canceled" ? "neutral" : "warning"}>{t.kind === "income" && t.status === "paid" ? "Recebida" : STATUS_LABEL[t.status]}</Badge>}
                  <Amount value={sign * Number(t.amount)} tone className="w-28 text-right font-semibold" />
                </div>
                {t.status === "pending" && !t.card_id && (accounts ?? []).length > 0 && (
                  <div className="basis-full sm:basis-auto"><MarkPaidForm id={t.id} accountId={t.account_id} accounts={accounts ?? []} /></div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
