import type { Metadata } from "next";
import Link from "next/link";
import { Archive, ArchiveRestore, ChevronRight, CreditCard } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { Amount } from "@/components/layout/ui-prefs";
import { ProgressBar } from "@/components/dashboard/charts";
import { CardDialog } from "@/components/finance/card-forms";
import { archiveCard } from "./actions";
import { INVOICE_STATUS_LABEL, type CardSummary, type Invoice } from "@/lib/types";
import { formatDate } from "@/lib/dates";
import { toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Cartões" };

const TONE = { open: "info", closed: "warning", overdue: "danger", paid: "success" } as const;

export default async function CardsPage() {
  const { supabase, family } = await requireFamily();
  const [{ data: cs }, { data: inv }, { data: accs }, { data: mems }] = await Promise.all([
    supabase.from("v_card_summary").select("*").eq("family_id", family.id).order("archived").order("name"),
    supabase.from("v_invoices").select("*").eq("family_id", family.id).is("paid_at", null).order("due_date"),
    supabase.from("accounts").select("id, name").eq("family_id", family.id).eq("archived", false).order("name"),
    supabase.from("family_members").select("id, display_name").eq("family_id", family.id).eq("active", true).order("display_name"),
  ]);
  const cards = (cs ?? []) as CardSummary[];
  const invoices = ((inv ?? []) as Invoice[]).filter((i) => toCents(i.total) - toCents(i.paid_amount) > 0);
  const accounts = accs ?? [];
  const members = mems ?? [];
  const nextByCard = new Map<string, Invoice>();
  for (const i of invoices) if (!nextByCard.has(i.card_id)) nextByCard.set(i.card_id, i);
  const openTotal = invoices.reduce((s, i) => s + toCents(i.total) - toCents(i.paid_amount), 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Cartões de crédito"
        description={cards.length ? <>Em aberto (inclui parcelas futuras): <Amount value={openTotal / 100} className="font-semibold text-zinc-900" /></> : undefined}
        actions={<>
          {cards.length > 0 && <Link href="/financeiro/lancamentos/novo?tipo=expense&cartao=1" className={buttonVariants({ size: "sm", variant: "outline" })}>Compra no cartão</Link>}
          <CardDialog accounts={accounts} members={members} />
        </>} />

      {cards.length === 0 ? (
        <EmptyState icon={CreditCard} title="Nenhum cartão cadastrado" description="Cadastre o cartão com os dias de fechamento e vencimento. As compras entram automaticamente na fatura certa." action={<CardDialog accounts={accounts} members={members} />} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => {
            const next = nextByCard.get(c.id);
            const limit = toCents(c.credit_limit);
            return (
              <Card key={c.id} className={c.archived ? "opacity-60" : undefined}>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/financeiro/cartoes/${c.id}`} className="min-w-0 hover:underline">
                      <p className="truncate font-semibold">{c.name}</p>
                      <p className="text-xs text-zinc-500">{c.institution ? `${c.institution} · ` : ""}fecha dia {c.closing_day} · vence dia {c.due_day}{c.archived ? " · arquivado" : ""}</p>
                    </Link>
                    <div className="flex">
                      <CardDialog card={c} accounts={accounts} members={members} />
                      <ActionForm action={archiveCard} confirm={c.archived ? undefined : "Arquivar este cartão? O histórico é preservado."}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="archived" value={c.archived ? "0" : "1"} />
                        <SubmitButton variant="ghost" size="icon-sm" aria-label={c.archived ? "Reativar" : "Arquivar"}>{c.archived ? <ArchiveRestore /> : <Archive />}</SubmitButton>
                      </ActionForm>
                    </div>
                  </div>
                  {limit > 0 && (
                    <div className="text-sm">
                      <div className="mb-1 flex justify-between text-xs text-zinc-500"><span>Limite usado <Amount value={c.limit_used} /></span><span>de <Amount value={c.credit_limit} /></span></div>
                      <ProgressBar value={toCents(c.limit_used)} max={limit} />
                      <p className="mt-1 text-xs text-zinc-500">Disponível: <Amount value={c.limit_available} tone /></p>
                    </div>
                  )}
                  <Link href={`/financeiro/cartoes/${c.id}`} className="flex items-center justify-between rounded-lg bg-zinc-50 p-2 text-sm hover:bg-zinc-100">
                    {next ? (
                      <span>Próxima fatura: <Amount value={(toCents(next.total) - toCents(next.paid_amount)) / 100} className="font-semibold" /> · vence {formatDate(next.due_date)}</span>
                    ) : <span className="text-zinc-500">Nenhuma fatura em aberto</span>}
                    <ChevronRight className="size-4 shrink-0 text-zinc-400" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {invoices.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Faturas em aberto</CardTitle></CardHeader>
          <CardContent className="py-2">
            <ul className="divide-y divide-zinc-100">
              {invoices.map((i) => (
                <li key={i.id}>
                  <Link href={`/financeiro/cartoes/${i.card_id}?fatura=${i.reference_month.slice(0, 7)}`} className="flex items-center justify-between gap-2 py-2 text-sm hover:bg-zinc-50">
                    <div className="min-w-0"><p className="truncate font-medium">{i.card_name}</p><p className="text-xs text-zinc-500">Fecha {formatDate(i.closing_date)} · vence {formatDate(i.due_date)}</p></div>
                    <div className="flex items-center gap-2"><Badge tone={TONE[i.status]}>{INVOICE_STATUS_LABEL[i.status]}</Badge><Amount value={(toCents(i.total) - toCents(i.paid_amount)) / 100} /></div>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
