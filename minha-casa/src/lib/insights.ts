import type { DashboardSummary } from "@/lib/types";
import { formatBRL, percentChange } from "@/lib/money";

/**
 * Avisos automáticos baseados apenas nos dados (sem IA paga):
 * aumento significativo de despesas, despesas acima das receitas,
 * contas vencidas e orçamentos estourados.
 */
export function buildInsights(d: DashboardSummary): Array<{ text: string; tone: "warning" | "info" }> {
  const out: Array<{ text: string; tone: "warning" | "info" }> = [];
  const n = (v: unknown) => Number(v ?? 0);
  const change = percentChange(n(d.expense), n(d.prev_expense));
  if (change !== null && change >= 20 && n(d.expense) - n(d.prev_expense) >= 100) {
    out.push({ tone: "warning", text: `As despesas subiram ${change.toFixed(0)}% em relação ao período anterior (+${formatBRL(n(d.expense) - n(d.prev_expense))}).` });
  }
  if (n(d.expense) > n(d.income) && n(d.income) > 0) {
    out.push({ tone: "warning", text: `As despesas do período superam as receitas em ${formatBRL(n(d.expense) - n(d.income))}.` });
  }
  if (d.overdue_count > 0) {
    out.push({ tone: "warning", text: `Há ${d.overdue_count} conta(s) vencida(s) somando ${formatBRL(n(d.overdue_total))}.` });
  }
  for (const b of d.budgets) {
    const pct = n(b.planned) > 0 ? (n(b.spent) / n(b.planned)) * 100 : 0;
    if (pct >= 100) out.push({ tone: "warning", text: `Orçamento de ${b.category} estourado (${pct.toFixed(0)}%).` });
    else if (pct >= 80) out.push({ tone: "info", text: `Orçamento de ${b.category} em ${pct.toFixed(0)}% do limite.` });
  }
  return out;
}
