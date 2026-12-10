import type { Metadata } from "next";
import { Archive, ArchiveRestore, Lock, Trash2, Wallet } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Amount } from "@/components/layout/ui-prefs";
import { AccountDialog, TransferDialog } from "@/components/finance/account-forms";
import { archiveAccount, deleteTransfer } from "../actions";
import { ACCOUNT_TYPE_LABEL, type AccountBalance } from "@/lib/types";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Contas" };

export default async function AccountsPage({ searchParams }: PageProps<"/financeiro/contas">) {
  const sp = (await searchParams) as Record<string, string | undefined>;
  const { supabase, family } = await requireFamily();
  const [{ data: accs }, { data: transfers }] = await Promise.all([
    supabase.from("v_account_balances").select("*").eq("family_id", family.id).order("archived").order("name"),
    supabase.from("transfers").select("id, amount, transfer_date, description, from_account_id, to_account_id").eq("family_id", family.id).order("transfer_date", { ascending: false }).limit(20),
  ]);
  const accounts = (accs ?? []) as AccountBalance[];
  const active = accounts.filter((a) => !a.archived);
  const total = active.filter((a) => a.include_in_total).reduce((s, a) => s + Number(a.balance), 0);
  const name = new Map(accounts.map((a) => [a.id, a.name]));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Contas e carteiras" description={<>Saldo total: <Amount value={total} className="font-semibold text-zinc-900" /></>}
        actions={<><TransferDialog accounts={active} defaultOpen={sp.transferir === "1" && active.length >= 2} /><AccountDialog /></>} />

      {accounts.length === 0 ? (
        <EmptyState icon={Wallet} title="Nenhuma conta cadastrada" description="Cadastre contas correntes, poupanças, carteiras digitais, dinheiro em espécie e investimentos." action={<AccountDialog />} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((a) => (
            <Card key={a.id} className={a.archived ? "opacity-60" : undefined}>
              <CardContent className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate font-semibold">{a.visibility === "private" && <Lock className="size-3.5 text-zinc-400" />}{a.name}</p>
                    <p className="text-xs text-zinc-500">{ACCOUNT_TYPE_LABEL[a.type]}{a.institution ? ` · ${a.institution}` : ""}{a.archived ? " · arquivada" : ""}</p>
                  </div>
                  <div className="flex">
                    <AccountDialog account={a} />
                    <ActionForm action={archiveAccount} confirm={a.archived ? undefined : "Arquivar esta conta? O histórico é preservado."}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="archived" value={a.archived ? "0" : "1"} />
                      <SubmitButton variant="ghost" size="icon-sm">{a.archived ? <ArchiveRestore /> : <Archive />}</SubmitButton>
                    </ActionForm>
                  </div>
                </div>
                <Amount value={a.balance} tone className="text-2xl font-semibold" />
                <p className="text-xs text-zinc-500">Saldo inicial <Amount value={a.initial_balance} /> em {formatDate(a.initial_balance_date)}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader><CardTitle>Transferências recentes</CardTitle></CardHeader>
        <CardContent className="py-2">
          {(transfers ?? []).length === 0 ? <p className="py-2 text-sm text-zinc-500">Nenhuma transferência.</p> : (
            <ul className="divide-y divide-zinc-100">
              {(transfers ?? []).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate">{name.get(t.from_account_id)} → {name.get(t.to_account_id)}</p>
                    <p className="text-xs text-zinc-500">{formatDate(t.transfer_date)}{t.description ? ` · ${t.description}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Amount value={t.amount} />
                    <ActionForm action={deleteTransfer} confirm="Excluir esta transferência?">
                      <input type="hidden" name="id" value={t.id} />
                      <SubmitButton variant="ghost" size="icon-sm"><Trash2 /></SubmitButton>
                    </ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
