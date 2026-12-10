"use client";

import { useState } from "react";
import { Pencil, Plus, ArrowLeftRight } from "lucide-react";
import { saveAccount, createTransfer } from "@/app/(app)/financeiro/actions";
import { useFormAction } from "@/lib/use-form-action";
import { fieldValue } from "@/lib/action-state";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { ACCOUNT_TYPE_LABEL, type Account } from "@/lib/types";
import { todayISO } from "@/lib/dates";
import { moneyInput } from "@/lib/money";

export function AccountDialog({ account }: { account?: Account }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(saveAccount, () => setOpen(false));
  const e = state.fieldErrors ?? {};
  return (
    <>
      {account ? (
        <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={`Editar ${account.name}`}><Pencil /></Button>
      ) : (
        <Button size="sm" onClick={() => setOpen(true)}><Plus />Nova conta</Button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={account ? "Editar conta" : "Nova conta"}>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={account?.id ?? ""} />
          <FormMessage state={state} />
          <Field label="Nome" htmlFor="acc_name" error={e.name}><Input id="acc_name" name="name" defaultValue={fieldValue(state, "name", account?.name)} placeholder="Ex.: Nubank, Carteira" required /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo" htmlFor="acc_type"><Select id="acc_type" name="type" defaultValue={fieldValue(state, "type", account?.type ?? "checking")}>
              {Object.entries(ACCOUNT_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select></Field>
            <Field label="Instituição" htmlFor="acc_inst"><Input id="acc_inst" name="institution" defaultValue={fieldValue(state, "institution", account?.institution)} /></Field>
            <Field label="Saldo inicial (R$)" htmlFor="acc_bal" error={e.initial_balance} hint="Pode ser negativo."><Input id="acc_bal" name="initial_balance" inputMode="decimal" defaultValue={fieldValue(state, "initial_balance", account ? moneyInput(account.initial_balance) : "")} placeholder="0,00" /></Field>
            <Field label="Data do saldo inicial" htmlFor="acc_date" error={e.initial_balance_date}><Input id="acc_date" name="initial_balance_date" type="date" defaultValue={fieldValue(state, "initial_balance_date", account?.initial_balance_date ?? todayISO())} /></Field>
          </div>
          <Field label="Visibilidade" htmlFor="acc_vis"><Select id="acc_vis" name="visibility" defaultValue={fieldValue(state, "visibility", account?.visibility ?? "shared")}>
            <option value="shared">Compartilhada com a família</option><option value="private">Privada (só eu vejo)</option>
          </Select></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="include_in_total" defaultChecked={account?.include_in_total ?? true} className="size-4 accent-brand-600" />Somar no saldo total</label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Salvando...">Salvar</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function TransferDialog({ accounts, defaultOpen }: { accounts: Array<{ id: string; name: string }>; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const [state, action] = useFormAction(createTransfer, () => setOpen(false));
  const e = state.fieldErrors ?? {};
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} disabled={accounts.length < 2} title={accounts.length < 2 ? "Cadastre pelo menos duas contas" : undefined}><ArrowLeftRight />Transferir</Button>
      {state.success && <FormMessage state={state} />}
      <Modal open={open} onClose={() => setOpen(false)} title="Transferência entre contas" description="Não conta como receita nem despesa.">
        <form action={action} className="flex flex-col gap-4">
          <FormMessage state={state.error ? state : undefined} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="De" htmlFor="tr_from" error={e.from_account_id}><Select id="tr_from" name="from_account_id" defaultValue={fieldValue(state, "from_account_id", accounts[0]?.id)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
            <Field label="Para" htmlFor="tr_to" error={e.to_account_id}><Select id="tr_to" name="to_account_id" defaultValue={fieldValue(state, "to_account_id", accounts[1]?.id)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
            <Field label="Valor (R$)" htmlFor="tr_amount" error={e.amount}><Input id="tr_amount" name="amount" inputMode="decimal" placeholder="0,00" defaultValue={fieldValue(state, "amount")} required /></Field>
            <Field label="Data" htmlFor="tr_date" error={e.transfer_date}><Input id="tr_date" name="transfer_date" type="date" defaultValue={fieldValue(state, "transfer_date", todayISO())} /></Field>
          </div>
          <Field label="Descrição (opcional)" htmlFor="tr_desc"><Input id="tr_desc" name="description" defaultValue={fieldValue(state, "description")} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Transferindo...">Transferir</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
