"use client";

import { useState } from "react";
import { AlertTriangle, CircleAlert } from "lucide-react";
import { saveBudgets } from "@/app/(app)/financeiro/orcamento/actions";
import { useFormAction } from "@/lib/use-form-action";
import { fieldValue } from "@/lib/action-state";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { ProgressBar } from "@/components/dashboard/charts";
import { Amount } from "@/components/layout/ui-prefs";
import { moneyInput, toCents } from "@/lib/money";

export type BudgetRow = { category_id: string; name: string; color: string | null; planned: number | null; spent: number; prev_spent: number };

/** Orçamento x realizado por categoria. Valores em centavos. */
export function BudgetForm({ month, rows, alertPct }: { month: string; rows: BudgetRow[]; alertPct: number }) {
  const [state, action] = useFormAction(saveBudgets);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.category_id, fieldValue(state, `b_${r.category_id}`, r.planned ? moneyInput(r.planned / 100) : "")])));
  const [showAll, setShowAll] = useState(rows.every((r) => r.planned === null));
  const e = state.fieldErrors ?? {};

  const planned = (id: string) => { const c = toCents(values[id] ?? ""); return Number.isFinite(c) && c > 0 ? c : 0; };
  const budgeted = rows.filter((r) => planned(r.category_id) > 0);
  const totalPlanned = budgeted.reduce((s, r) => s + planned(r.category_id), 0);
  const totalSpent = budgeted.reduce((s, r) => s + r.spent, 0);
  const unbudgetedSpent = rows.filter((r) => planned(r.category_id) === 0).reduce((s, r) => s + Math.max(0, r.spent), 0);
  const visible = showAll ? rows : rows.filter((r) => r.planned !== null || r.spent > 0 || planned(r.category_id) > 0);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="month" value={month} />
      <FormMessage state={state} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Planejado" value={totalPlanned} />
        <Stat label="Realizado (categorias orçadas)" value={totalSpent} />
        <Stat label="Disponível" value={totalPlanned - totalSpent} tone />
        <Stat label="Gasto sem orçamento" value={unbudgetedSpent} />
      </div>
      {totalPlanned > 0 && <ProgressBar value={totalSpent} max={totalPlanned} warnAt={alertPct} />}

      <ul className="flex flex-col divide-y divide-zinc-100 rounded-xl border border-zinc-200">
        {visible.map((r) => {
          const p = planned(r.category_id);
          const pct = p > 0 ? Math.round((r.spent / p) * 100) : null;
          return (
            <li key={r.category_id} className="flex flex-col gap-2 p-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color ?? "#94a3b8" }} aria-hidden />
                <label htmlFor={`b_${r.category_id}`} className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</label>
                <div className="w-32">
                  <Input id={`b_${r.category_id}`} name={`b_${r.category_id}`} inputMode="decimal" placeholder="Sem limite" aria-label={`Orçamento de ${r.name} (R$)`}
                    value={values[r.category_id] ?? ""} onChange={(ev) => setValues((v) => ({ ...v, [r.category_id]: ev.target.value }))}
                    className={e[`b_${r.category_id}`] ? "border-red-500" : undefined} />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                <span>Gasto: <Amount value={r.spent / 100} className="font-medium text-zinc-800" />{p > 0 && <> de <Amount value={p / 100} /> ({pct}%)</>}</span>
                <span>Mês anterior: <Amount value={r.prev_spent / 100} /></span>
              </div>
              {p > 0 && (
                <>
                  <ProgressBar value={r.spent} max={p} warnAt={alertPct} />
                  {pct !== null && pct >= 100 ? (
                    <p className="flex items-center gap-1 text-xs font-medium text-red-700"><CircleAlert className="size-3.5" />Acima do orçamento em <Amount value={(r.spent - p) / 100} /></p>
                  ) : pct !== null && pct >= alertPct ? (
                    <p className="flex items-center gap-1 text-xs font-medium text-amber-800"><AlertTriangle className="size-3.5" />Atingiu {pct}% do orçamento</p>
                  ) : null}
                </>
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {rows.length !== visible.length || showAll ? (
          <button type="button" onClick={() => setShowAll((s) => !s)} className="text-sm text-brand-700 hover:underline">
            {showAll ? "Mostrar só categorias com orçamento ou gasto" : `Mostrar todas as categorias (${rows.length})`}
          </button>
        ) : <span />}
        <SubmitButton pendingText="Salvando...">Salvar orçamento</SubmitButton>
      </div>
    </form>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: boolean }) {
  return (
    <div className="rounded-xl bg-zinc-50 p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <Amount value={value / 100} tone={tone} className="text-lg font-semibold" />
    </div>
  );
}
