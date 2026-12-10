import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Copy, Repeat } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { BudgetForm, type BudgetRow } from "@/components/finance/budget-form";
import { copyPreviousBudget, repeatBudgetUntilDecember } from "./actions";
import { addMonths, monthName, todayISO } from "@/lib/dates";
import { toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Orçamento" };

export default async function BudgetPage({ searchParams }: PageProps<"/financeiro/orcamento">) {
  const sp = (await searchParams) as Record<string, string | undefined>;
  const ym = sp.mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : todayISO().slice(0, 7);
  const month = `${ym}-01`;
  const { supabase, family } = await requireFamily();
  const [{ data, error }, { data: settings }] = await Promise.all([
    supabase.rpc("budget_overview", { p_family: family.id, p_month: month }),
    supabase.from("family_settings").select("budget_alert_pct").eq("family_id", family.id).maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  const rows: BudgetRow[] = ((data ?? []) as Array<{ category_id: string; name: string; color: string | null; planned: string | number | null; spent: string | number; prev_spent: string | number }>)
    .map((r) => ({ category_id: r.category_id, name: r.name, color: r.color, planned: r.planned === null ? null : toCents(r.planned), spent: toCents(r.spent), prev_spent: toCents(r.prev_spent) }));
  const m = Number(ym.slice(5, 7));
  const label = `${monthName(m)[0].toUpperCase()}${monthName(m).slice(1)} de ${ym.slice(0, 4)}`;
  const prev = addMonths(month, -1).slice(0, 7);
  const next = addMonths(month, 1).slice(0, 7);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Orçamento mensal" description="Limite por categoria. O realizado considera a competência e desconta estornos."
        actions={<>
          <ActionForm action={copyPreviousBudget}><input type="hidden" name="month" value={month} /><SubmitButton size="sm" variant="outline"><Copy />Copiar do mês anterior</SubmitButton></ActionForm>
          {m < 12 && <ActionForm action={repeatBudgetUntilDecember} confirm="Repetir os valores deste mês nos próximos meses do ano? Meses já definidos não são alterados."><input type="hidden" name="month" value={month} /><SubmitButton size="sm" variant="outline"><Repeat />Repetir até dezembro</SubmitButton></ActionForm>}
        </>} />

      <div className="flex items-center justify-between gap-2">
        <Link href={`/financeiro/orcamento?mes=${prev}`} className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label="Mês anterior"><ChevronLeft />Anterior</Link>
        <h2 className="text-lg font-semibold">{label}</h2>
        <Link href={`/financeiro/orcamento?mes=${next}`} className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label="Próximo mês">Próximo<ChevronRight /></Link>
      </div>

      <Card><CardContent>
        <BudgetForm key={month} month={month} rows={rows} alertPct={Number((settings?.budget_alert_pct as number[] | null)?.[0] ?? 80)} />
      </CardContent></Card>
    </div>
  );
}
