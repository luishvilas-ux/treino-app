import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, Pencil, RotateCcw } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { Amount } from "@/components/layout/ui-prefs";
import { PayInvoiceDialog, RefundDialog } from "@/components/finance/card-forms";
import { cancelInstallments, reopenInvoice } from "../actions";
import { INVOICE_STATUS_LABEL, type CardSummary, type Category, type Invoice, type Transaction } from "@/lib/types";
import { formatDate, shortMonthLabel } from "@/lib/dates";
import { toCents } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Fatura do cartão" };

const TONE = { open: "info", closed: "warning", overdue: "danger", paid: "success" } as const;

export default async function CardDetailPage({ params, searchParams }: PageProps<"/financeiro/cartoes/[id]">) {
  const { id } = await params;
  const sp = (await searchParams) as Record<string, string | undefined>;
  const { supabase, family, isAdmin } = await requireFamily();

  const { data: card } = await supabase.from("v_card_summary").select("*").eq("id", id).eq("family_id", family.id).maybeSingle<CardSummary>();
  if (!card) notFound();

  const [{ data: inv }, { data: accs }, { data: cats }] = await Promise.all([
    supabase.from("v_invoices").select("*").eq("card_id", id).order("reference_month"),
    supabase.from("accounts").select("id, name").eq("family_id", family.id).eq("archived", false).order("name"),
    supabase.from("categories").select("*").eq("family_id", family.id).order("name"),
  ]);
  const invoices = (inv ?? []) as Invoice[];
  const accounts = accs ?? [];
  const categories = (cats ?? []) as Category[];
  const catName = new Map(categories.map((c) => [c.id, c.name]));

  // Fatura exibida: a pedida na URL; senão a primeira não paga; senão a última.
  const wanted = sp.fatura && /^\d{4}-\d{2}$/.test(sp.fatura) ? `${sp.fatura}-01` : null;
  const current = (wanted && invoices.find((i) => i.reference_month === wanted))
    ?? invoices.find((i) => !i.paid_at && toCents(i.total) > 0)
    ?? invoices.at(-1);

  const [{ data: txs }, { data: pays }] = current
    ? await Promise.all([
      supabase.from("transactions").select("*").eq("invoice_id", current.id).order("competence_date").order("created_at"),
      supabase.from("invoice_payments").select("id, amount, paid_date, account_id").eq("invoice_id", current.id).order("paid_date"),
    ])
    : [{ data: [] }, { data: [] }];
  const items = (txs ?? []) as Transaction[];
  const payments = pays ?? [];
  const accName = new Map(accounts.map((a) => [a.id, a.name]));
  const total = current ? toCents(current.total) : 0;
  const paid = current ? toCents(current.paid_amount) : 0;
  const remaining = total - paid;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={card.name} backHref="/financeiro/cartoes" backLabel="Cartões"
        description={`Fecha dia ${card.closing_day} · vence dia ${card.due_day}${toCents(card.credit_limit) > 0 ? "" : " · sem limite informado"}`}
        actions={<Link href={`/financeiro/lancamentos/novo?tipo=expense&cartao=${card.id}`} className={buttonVariants({ size: "sm" })}>Nova compra</Link>} />

      {invoices.length === 0 || !current ? (
        <Card><CardContent><p className="text-sm text-zinc-500">Nenhuma compra lançada neste cartão ainda.</p></CardContent></Card>
      ) : (
        <>
          <nav aria-label="Faturas" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
            {invoices.map((i) => (
              <Link key={i.id} href={`/financeiro/cartoes/${id}?fatura=${i.reference_month.slice(0, 7)}`} aria-current={i.id === current.id ? "page" : undefined}
                className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm", i.id === current.id ? "bg-brand-600 text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200")}>
                {shortMonthLabel(i.reference_month.slice(0, 7))}
              </Link>
            ))}
          </nav>

          <Card>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-zinc-500">Fatura de {shortMonthLabel(current.reference_month.slice(0, 7))} <Badge tone={TONE[current.status]}>{INVOICE_STATUS_LABEL[current.status]}</Badge></p>
                  <Amount value={total / 100} className="text-3xl font-semibold" />
                  <p className="text-xs text-zinc-500">Fecha {formatDate(current.closing_date)} · vence {formatDate(current.due_date)}</p>
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                  <dt className="text-zinc-500">Pago</dt><dd className="text-right"><Amount value={paid / 100} /></dd>
                  <dt className="text-zinc-500">Restante</dt><dd className="text-right font-semibold"><Amount value={Math.max(0, remaining) / 100} /></dd>
                </dl>
              </div>
              <div className="flex flex-wrap gap-2">
                {!current.paid_at && remaining > 0 && (
                  <PayInvoiceDialog invoiceId={current.id} remaining={remaining} accounts={accounts} defaultAccountId={card.default_account_id} label={shortMonthLabel(current.reference_month.slice(0, 7))} />
                )}
                <RefundDialog cardId={card.id} categories={categories} />
                {isAdmin && payments.length > 0 && (
                  <ActionForm action={reopenInvoice} confirm="Desfazer todos os pagamentos desta fatura? Os valores voltam para as contas.">
                    <input type="hidden" name="invoice_id" value={current.id} />
                    <SubmitButton size="sm" variant="outline"><RotateCcw />Desfazer pagamento</SubmitButton>
                  </ActionForm>
                )}
              </div>
              {payments.length > 0 && (
                <ul className="rounded-lg bg-zinc-50 p-2 text-xs text-zinc-600">
                  {payments.map((p) => <li key={p.id}>Pago em {formatDate(p.paid_date)} pela conta {accName.get(p.account_id) ?? "—"}: <Amount value={p.amount} /></li>)}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Lançamentos da fatura</CardTitle><span className="text-xs text-zinc-500">{items.length}</span></CardHeader>
            <CardContent className="py-2">
              {items.length === 0 ? <p className="py-2 text-sm text-zinc-500">Sem lançamentos nesta fatura.</p> : (
                <ul className="divide-y divide-zinc-100">
                  {items.map((t) => {
                    const canceled = t.status === "canceled";
                    return (
                      <li key={t.id} className={cn("flex items-center justify-between gap-2 py-2 text-sm", canceled && "opacity-50")}>
                        <div className="min-w-0">
                          <p className={cn("truncate", canceled && "line-through")}>{t.description}</p>
                          <p className="text-xs text-zinc-500">{formatDate(t.competence_date)} · {t.category_id ? catName.get(t.category_id) ?? "—" : "Sem categoria"}{t.kind === "refund" ? " · estorno" : ""}{canceled ? " · cancelado" : ""}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Amount value={t.kind === "refund" ? -toCents(t.amount) / 100 : t.amount} tone={t.kind === "refund"} signed={t.kind === "refund"} />
                          {t.installment_group_id && t.status === "pending" && (
                            <ActionForm action={cancelInstallments} confirm="Cancelar esta parcela e as seguintes ainda não pagas?">
                              <input type="hidden" name="group" value={t.installment_group_id} />
                              <input type="hidden" name="from" value={t.installment_number ?? 1} />
                              <SubmitButton variant="ghost" size="icon-sm" aria-label="Cancelar parcelas restantes"><Ban /></SubmitButton>
                            </ActionForm>
                          )}
                          {!canceled && (
                            <Link href={`/financeiro/lancamentos/${t.id}?voltar=${encodeURIComponent(`/financeiro/cartoes/${id}?fatura=${current.reference_month.slice(0, 7)}`)}`} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label={`Editar ${t.description}`}><Pencil /></Link>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
