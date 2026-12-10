"use client";

import { deleteTransaction, stopRecurrence, updateRecurrenceFrom, markPaid } from "@/app/(app)/financeiro/actions";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Field, Input } from "@/components/ui/input";
import { FormMessage } from "@/components/ui/form-message";
import { useFormAction } from "@/lib/use-form-action";
import { formatDate } from "@/lib/dates";
import { moneyInput } from "@/lib/money";
import type { Transaction } from "@/lib/types";

export function DeleteTransaction({ tx, back }: { tx: Transaction; back: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionForm action={deleteTransaction} confirm="Excluir este lançamento? Esta ação não pode ser desfeita.">
        <input type="hidden" name="id" value={tx.id} />
        <input type="hidden" name="back" value={back} />
        <SubmitButton variant="destructive-outline" pendingText="Excluindo...">{tx.installment_group_id ? "Excluir só esta parcela" : "Excluir lançamento"}</SubmitButton>
      </ActionForm>
      {tx.installment_group_id && (
        <ActionForm action={deleteTransaction} confirm="Excluir todas as parcelas não pagas deste parcelamento?">
          <input type="hidden" name="id" value={tx.id} />
          <input type="hidden" name="scope" value="group" />
          <input type="hidden" name="back" value={back} />
          <SubmitButton variant="destructive-outline" pendingText="Excluindo...">Excluir parcelas não pagas</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

export function RecurrenceTools({ tx, back }: { tx: Transaction; back: string }) {
  const [state, action] = useFormAction(updateRecurrenceFrom);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600">
        Ocorrência de {formatDate(tx.occurrence_date)}. O formulário acima altera <b>só esta</b> ocorrência. Para alterar <b>esta e as próximas</b>:
      </p>
      <form action={action} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="recurrence_id" value={tx.recurrence_id ?? ""} />
        <input type="hidden" name="from" value={tx.occurrence_date ?? ""} />
        <input type="hidden" name="back" value={back} />
        <Field label="Novo valor (R$)" htmlFor="rec_amount"><Input id="rec_amount" name="amount" inputMode="decimal" defaultValue={moneyInput(tx.amount)} className="w-36" /></Field>
        <Field label="Descrição" htmlFor="rec_desc"><Input id="rec_desc" name="description" defaultValue={tx.description} /></Field>
        <SubmitButton variant="outline" pendingText="Aplicando...">Aplicar a esta e às próximas</SubmitButton>
      </form>
      <FormMessage state={state} />
      <ActionForm action={stopRecurrence} confirm="Encerrar a recorrência? As próximas ocorrências pendentes serão removidas; as já pagas ficam no histórico.">
        <input type="hidden" name="recurrence_id" value={tx.recurrence_id ?? ""} />
        <input type="hidden" name="from" value={tx.occurrence_date ?? ""} />
        <input type="hidden" name="back" value={back} />
        <SubmitButton variant="ghost" pendingText="Encerrando...">Encerrar a recorrência após esta ocorrência</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function MarkPaidForm({ id, accountId, accounts }: { id: string; accountId: string | null; accounts: Array<{ id: string; name: string }> }) {
  return (
    <ActionForm action={markPaid} className="flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <select name="account_id" defaultValue={accountId ?? accounts[0]?.id ?? ""} aria-label="Conta" className="h-8 max-w-32 rounded-md border border-zinc-200 bg-surface px-1 text-xs">
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      <SubmitButton size="sm" variant="outline" className="h-8">Pagar</SubmitButton>
    </ActionForm>
  );
}
