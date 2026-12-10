import type { Metadata } from "next";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { TransactionForm } from "@/components/finance/transaction-form";
import { loadFinanceFormData } from "../../data";
import type { Transaction } from "@/lib/types";
import { todayISO } from "@/lib/dates";

export const metadata: Metadata = { title: "Novo lançamento" };

export default async function NewTransactionPage({ searchParams }: PageProps<"/financeiro/lancamentos/novo">) {
  const sp = (await searchParams) as Record<string, string | undefined>;
  const { supabase, family, member } = await requireFamily();
  const data = await loadFinanceFormData(supabase, family.id);
  let base: Partial<Transaction> | undefined;
  // Duplicar: copia os dados de um lançamento anterior (sem id, datas de hoje, pendente).
  if (sp.duplicar) {
    const { data: src } = await supabase.from("transactions").select("*").eq("id", sp.duplicar).eq("family_id", family.id).maybeSingle<Transaction>();
    if (src) {
      const { id: _id, installment_group_id: _g, recurrence_id: _r, ...rest } = src;
      void _id; void _g; void _r;
      base = { ...rest, source_type: "manual", description: src.description.replace(/ \(\d+\/\d+\)$/, ""), competence_date: todayISO(), due_date: todayISO(), status: "pending", paid_date: null };
    }
  }
  // ?cartao=<id> pré-seleciona o cartão; ?cartao=1 escolhe o único/primeiro.
  const defaultCardId = sp.cartao ? (data.cards.find((c) => c.id === sp.cartao) ?? data.cards[0])?.id : undefined;
  const kind = sp.tipo === "income" ? "income" : base?.kind === "income" ? "income" : "expense";
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={sp.duplicar ? "Duplicar lançamento" : kind === "income" ? "Nova receita" : "Nova despesa"} backHref={sp.cartao ? "/financeiro/cartoes" : "/financeiro/lancamentos"} />
      <Card><CardContent>
        <TransactionForm kind={kind} {...data} defaultCardId={defaultCardId} tx={base ? { ...base, id: undefined } : undefined} back={sp.cartao ? `/financeiro/cartoes${data.cards.some((c) => c.id === sp.cartao) ? `/${sp.cartao}` : ""}` : "/financeiro/lancamentos"} myMemberId={member.id} />
      </CardContent></Card>
    </div>
  );
}
