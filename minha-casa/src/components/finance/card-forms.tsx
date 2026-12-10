"use client";

import { useState } from "react";
import { CreditCard, Pencil, Plus, Undo2 } from "lucide-react";
import { addRefund, payInvoice, saveCard } from "@/app/(app)/financeiro/cartoes/actions";
import { useFormAction } from "@/lib/use-form-action";
import { fieldValue } from "@/lib/action-state";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { moneyInput } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import type { Category, CreditCard as Card } from "@/lib/types";

type Opt = { id: string; name: string };

export function CardDialog({ card, accounts, members }: { card?: Card; accounts: Opt[]; members: Array<{ id: string; display_name: string }> }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(saveCard, () => setOpen(false));
  const e = state.fieldErrors ?? {};
  return (
    <>
      {card ? (
        <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={`Editar ${card.name}`}><Pencil /></Button>
      ) : (
        <Button size="sm" onClick={() => setOpen(true)}><Plus />Novo cartão</Button>
      )}
      {state.success && !open && <FormMessage state={state} />}
      <Modal open={open} onClose={() => setOpen(false)} title={card ? "Editar cartão" : "Novo cartão de crédito"}
        description="Compras a partir do dia de fechamento entram na fatura seguinte.">
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={card?.id ?? ""} />
          <FormMessage state={state.error ? state : undefined} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nome" htmlFor="card_name" error={e.name} className="col-span-2"><Input id="card_name" name="name" defaultValue={fieldValue(state, "name", card?.name)} placeholder="Ex.: Nubank Ana" required /></Field>
            <Field label="Instituição" htmlFor="card_inst"><Input id="card_inst" name="institution" defaultValue={fieldValue(state, "institution", card?.institution)} /></Field>
            <Field label="Limite (R$)" htmlFor="card_limit" error={e.credit_limit}><Input id="card_limit" name="credit_limit" inputMode="decimal" placeholder="0,00" defaultValue={fieldValue(state, "credit_limit", card ? moneyInput(card.credit_limit) : "")} /></Field>
            <Field label="Dia de fechamento" htmlFor="card_close" error={e.closing_day}><Input id="card_close" name="closing_day" type="number" min={1} max={31} defaultValue={fieldValue(state, "closing_day", card?.closing_day ?? "")} required /></Field>
            <Field label="Dia de vencimento" htmlFor="card_due" error={e.due_day}><Input id="card_due" name="due_day" type="number" min={1} max={31} defaultValue={fieldValue(state, "due_day", card?.due_day ?? "")} required /></Field>
            <Field label="Titular" htmlFor="card_holder"><Select id="card_holder" name="holder_member_id" defaultValue={fieldValue(state, "holder_member_id", card?.holder_member_id ?? "")}>
              <option value="">—</option>{members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
            </Select></Field>
            <Field label="Conta que paga a fatura" htmlFor="card_acc"><Select id="card_acc" name="default_account_id" defaultValue={fieldValue(state, "default_account_id", card?.default_account_id ?? "")}>
              <option value="">—</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select></Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Salvando...">Salvar</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function PayInvoiceDialog({ invoiceId, remaining, accounts, defaultAccountId, label }: {
  invoiceId: string; remaining: number; accounts: Opt[]; defaultAccountId?: string | null; label: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(payInvoice, () => setOpen(false));
  const e = state.fieldErrors ?? {};
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} disabled={accounts.length === 0} title={accounts.length === 0 ? "Cadastre uma conta" : undefined}><CreditCard />Pagar fatura</Button>
      {state.success && !open && <div className="basis-full"><FormMessage state={state} /></div>}
      <Modal open={open} onClose={() => setOpen(false)} title={`Pagar fatura de ${label}`}
        description="O pagamento sai da conta escolhida. As compras já foram contadas como despesas, então nenhuma despesa nova é criada.">
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="invoice_id" value={invoiceId} />
          <FormMessage state={state.error ? state : undefined} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Conta" htmlFor="pay_acc" error={e.account_id} className="col-span-2"><Select id="pay_acc" name="account_id" defaultValue={fieldValue(state, "account_id", defaultAccountId ?? accounts[0]?.id)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select></Field>
            <Field label="Valor (R$)" htmlFor="pay_amount" error={e.amount} hint="Menor que o total = pagamento parcial."><Input id="pay_amount" name="amount" inputMode="decimal" defaultValue={fieldValue(state, "amount", moneyInput(remaining / 100))} required /></Field>
            <Field label="Data" htmlFor="pay_date" error={e.paid_date}><Input id="pay_date" name="paid_date" type="date" defaultValue={fieldValue(state, "paid_date", todayISO())} /></Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Registrando...">Confirmar pagamento</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function RefundDialog({ cardId, categories }: { cardId: string; categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(addRefund, () => setOpen(false));
  const e = state.fieldErrors ?? {};
  const cats = categories.filter((c) => c.kind === "expense" && !c.archived);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Undo2 />Estorno</Button>
      {state.success && !open && <div className="basis-full"><FormMessage state={state} /></div>}
      <Modal open={open} onClose={() => setOpen(false)} title="Registrar estorno" description="Crédito lançado pela operadora. Abate da fatura em que cair e reduz a despesa da categoria.">
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="card_id" value={cardId} />
          <FormMessage state={state.error ? state : undefined} />
          <Field label="Descrição" htmlFor="rf_desc" error={e.description}><Input id="rf_desc" name="description" defaultValue={fieldValue(state, "description")} placeholder="Ex.: Estorno loja X" required /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor (R$)" htmlFor="rf_amount" error={e.amount}><Input id="rf_amount" name="amount" inputMode="decimal" placeholder="0,00" defaultValue={fieldValue(state, "amount")} required /></Field>
            <Field label="Data" htmlFor="rf_date" error={e.competence_date}><Input id="rf_date" name="competence_date" type="date" defaultValue={fieldValue(state, "competence_date", todayISO())} /></Field>
          </div>
          <Field label="Categoria da compra original" htmlFor="rf_cat"><Select id="rf_cat" name="category_id" defaultValue={fieldValue(state, "category_id", "")}>
            <option value="">Sem categoria</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Salvando...">Registrar</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
