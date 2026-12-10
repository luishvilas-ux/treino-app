import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { TransactionForm } from "@/components/finance/transaction-form";
import { DeleteTransaction, RecurrenceTools } from "@/components/finance/transaction-tools";
import { loadFinanceFormData } from "../../data";
import type { Transaction } from "@/lib/types";
import { formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Editar lançamento" };

export default async function EditTransactionPage({ params, searchParams }: PageProps<"/financeiro/lancamentos/[id]">) {
  const { id } = await params;
  const sp = (await searchParams) as Record<string, string | undefined>;
  const back = sp.voltar?.startsWith("/financeiro/lancamentos") || sp.voltar?.startsWith("/financeiro/cartoes") ? sp.voltar : "/financeiro/lancamentos";
  const { supabase, family, member } = await requireFamily();
  const { data: tx } = await supabase.from("transactions").select("*").eq("id", id).eq("family_id", family.id).maybeSingle<Transaction>();
  if (!tx) notFound();
  const data = await loadFinanceFormData(supabase, family.id);
  const { data: authors } = await supabase.from("family_members").select("user_id, display_name").eq("family_id", family.id);
  const nameOf = (uid: string | null) => authors?.find((a) => a.user_id === uid)?.display_name ?? "—";
  const linked = tx.source_type !== "manual";

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageHeader
        title={tx.kind === "income" ? "Editar receita" : tx.kind === "refund" ? "Editar estorno" : "Editar despesa"}
        backHref={back}
        description={<>Criado por {nameOf(tx.created_by)} em {formatDateTime(tx.created_at)}{tx.updated_by ? <> · alterado por {nameOf(tx.updated_by)} em {formatDateTime(tx.updated_at)}</> : null}</>}
        actions={!linked && <Link href={`/financeiro/lancamentos/novo?duplicar=${tx.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Copy />Duplicar</Link>}
      />
      {tx.installment_group_id && <p className="text-sm text-zinc-600">Parcela {tx.installment_number} de {tx.installment_total}.</p>}
      <Card><CardContent>
        <TransactionForm kind={tx.kind === "income" ? "income" : "expense"} {...data} tx={tx} back={back} myMemberId={member.id} />
      </CardContent></Card>
      {tx.recurrence_id && tx.occurrence_date && (
        <Card>
          <CardHeader><CardTitle>Recorrência</CardTitle></CardHeader>
          <CardContent><RecurrenceTools tx={tx} back={back} /></CardContent>
        </Card>
      )}
      {!linked && (
        <Card>
          <CardHeader><CardTitle>Excluir</CardTitle></CardHeader>
          <CardContent><DeleteTransaction tx={tx} back={back} /></CardContent>
        </Card>
      )}
    </div>
  );
}
