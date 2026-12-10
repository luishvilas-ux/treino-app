"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Sparkles } from "lucide-react";
import { saveTransaction } from "@/app/(app)/financeiro/actions";
import { fieldValue } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { buttonVariants } from "@/components/ui/button";
import { PAYMENT_METHOD_LABEL, type Category, type Transaction } from "@/lib/types";
import { formatBRL, moneyInput, toCents } from "@/lib/money";
import { diffDays, formatDate, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type RecentTx = { description: string; category_id: string | null; amount: string; competence_date: string; kind: string; account_id: string | null };

export function TransactionForm({
  kind: initialKind, categories, accounts, cards = [], defaultCardId, members, recent, tx, back, myMemberId,
}: {
  kind: "income" | "expense";
  categories: Category[];
  accounts: Array<{ id: string; name: string }>;
  cards?: Array<{ id: string; name: string }>;
  defaultCardId?: string;
  members: Array<{ id: string; display_name: string }>;
  recent: RecentTx[];
  tx?: Partial<Transaction>;
  back: string;
  myMemberId: string;
}) {
  const [state, action] = useFormAction(saveTransaction);
  const editing = Boolean(tx?.id);
  const [kind, setKind] = useState<"income" | "expense">(tx?.kind === "income" ? "income" : tx?.kind === "expense" ? "expense" : initialKind);
  const [description, setDescription] = useState(fieldValue(state, "description", tx?.description));
  const [categoryId, setCategoryId] = useState(fieldValue(state, "category_id", tx?.category_id));
  const [amount, setAmount] = useState(fieldValue(state, "amount", tx?.amount ? moneyInput(tx.amount) : ""));
  const [competence, setCompetence] = useState(fieldValue(state, "competence_date", tx?.competence_date ?? todayISO()));
  const [cardId, setCardId] = useState(fieldValue(state, "card_id", tx?.card_id ?? defaultCardId ?? ""));
  const [paid, setPaid] = useState(tx ? tx.status === "paid" : kind === "expense" && !cardId);
  // Estorno (lançado pela tela do cartão) mantém o tipo ao ser editado.
  const isRefund = tx?.kind === "refund";
  const [installments, setInstallments] = useState(1);
  const [repeat, setRepeat] = useState("");
  const e = state.fieldErrors ?? {};

  const cats = categories.filter((c) => c.kind === kind && !c.archived);
  const parents = cats.filter((c) => !c.parent_id);

  // Sugestão de categoria e valor a partir do histórico (mesma descrição).
  const suggestion = useMemo(() => {
    const q = description.trim().toLowerCase();
    if (q.length < 3) return null;
    return recent.find((r) => r.kind === kind && r.description.toLowerCase().startsWith(q) && r.category_id) ?? null;
  }, [description, recent, kind]);
  const descriptions = useMemo(() => [...new Set(recent.filter((r) => r.kind === kind).map((r) => r.description))].slice(0, 50), [recent, kind]);

  // Possível duplicidade: mesma descrição e valor em até 3 dias.
  const duplicate = useMemo(() => {
    if (editing) return null;
    const cents = toCents(amount);
    if (!cents || !description.trim()) return null;
    return recent.find((r) => r.kind === kind && toCents(r.amount) === cents && r.description.toLowerCase() === description.trim().toLowerCase()
      && Math.abs(diffDays(r.competence_date, competence)) <= 3) ?? null;
  }, [amount, description, competence, recent, kind, editing]);

  const linked = tx?.source_type && tx.source_type !== "manual";

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={tx?.id ?? ""} />
      <input type="hidden" name="kind" value={isRefund ? "refund" : kind} />
      <input type="hidden" name="back" value={back} />
      <FormMessage state={state} />
      {linked && <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-800">Lançamento gerado automaticamente por outro módulo. O valor só pode ser alterado no registro de origem.</p>}

      {!editing && (
        <div className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1" role="radiogroup" aria-label="Tipo">
          {(["expense", "income"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setCategoryId(""); if (k === "income") setCardId(""); }}
              className={cn("rounded-md py-2 text-sm font-medium text-zinc-600", kind === k && (k === "expense" ? "bg-surface text-red-700 shadow-xs" : "bg-surface text-brand-700 shadow-xs"))}>
              {k === "expense" ? "Despesa" : "Receita"}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Descrição" htmlFor="description" error={e.description} className="sm:col-span-2">
          <Input id="description" name="description" list="desc-list" value={description} onChange={(ev) => setDescription(ev.target.value)} required maxLength={120} autoFocus={!editing} />
          <datalist id="desc-list">{descriptions.map((d) => <option key={d} value={d} />)}</datalist>
        </Field>
        {suggestion && suggestion.category_id !== categoryId && (
          <button type="button" onClick={() => { setCategoryId(suggestion.category_id ?? ""); if (!amount) setAmount(moneyInput(suggestion.amount)); }}
            className="-mt-2 flex items-center gap-1.5 text-left text-sm text-brand-700 sm:col-span-2">
            <Sparkles className="size-4" />
            Usar como da última vez: {categories.find((c) => c.id === suggestion.category_id)?.name} · {formatBRL(suggestion.amount)}
          </button>
        )}
        <Field label="Valor (R$)" htmlFor="amount" error={e.amount}>
          <Input id="amount" name="amount" inputMode="decimal" placeholder="0,00" value={amount} onChange={(ev) => setAmount(ev.target.value)} required readOnly={Boolean(linked)} />
        </Field>
        <Field label="Categoria" htmlFor="category_id" error={e.category_id}>
          <Select id="category_id" name="category_id" value={categoryId ?? ""} onChange={(ev) => setCategoryId(ev.target.value)}>
            <option value="">Sem categoria</option>
            {parents.map((p) => {
              const subs = cats.filter((c) => c.parent_id === p.id);
              return subs.length ? (
                <optgroup key={p.id} label={p.name}>
                  <option value={p.id}>{p.name} (geral)</option>
                  {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              ) : <option key={p.id} value={p.id}>{p.name}</option>;
            })}
          </Select>
        </Field>
        <Field label="Data de competência" htmlFor="competence_date" error={e.competence_date} hint="Mês ao qual o valor pertence.">
          <Input id="competence_date" name="competence_date" type="date" value={competence} onChange={(ev) => setCompetence(ev.target.value)} required />
        </Field>
        {kind === "expense" && cards.length > 0 && (
          <Field label="Cartão de crédito" htmlFor="card_id" error={e.card_id} hint={cardId ? "Entra na fatura conforme a data da compra." : undefined}>
            <Select id="card_id" name="card_id" value={cardId ?? ""} onChange={(ev) => { setCardId(ev.target.value); if (ev.target.value) setPaid(false); }}>
              <option value="">Não (conta, Pix, boleto...)</option>
              {cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        )}
        {!cardId && (
          <>
            <Field label={kind === "expense" ? "Vencimento" : "Previsão de recebimento"} htmlFor="due_date" error={e.due_date}>
              <Input id="due_date" name="due_date" type="date" defaultValue={fieldValue(state, "due_date", tx?.due_date ?? "")} />
            </Field>
            <Field label={kind === "expense" ? "Conta de pagamento" : "Conta de destino"} htmlFor="account_id" error={e.account_id}>
              <Select id="account_id" name="account_id" defaultValue={fieldValue(state, "account_id", tx?.account_id ?? (accounts.length === 1 ? accounts[0].id : ""))}>
                <option value="">—</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </Field>
            <Field label="Forma de pagamento" htmlFor="payment_method">
              <Select id="payment_method" name="payment_method" defaultValue={fieldValue(state, "payment_method", tx?.payment_method ?? "")}>
                <option value="">—</option>
                {Object.entries(PAYMENT_METHOD_LABEL).filter(([k]) => k !== "credit").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </Field>
          </>
        )}
        <Field label="Responsável" htmlFor="member_id">
          <Select id="member_id" name="member_id" defaultValue={fieldValue(state, "member_id", tx?.member_id ?? myMemberId)}>
            <option value="">—</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
          </Select>
        </Field>
        <Field label="Visibilidade" htmlFor="visibility" hint="Privado: só você vê.">
          <Select id="visibility" name="visibility" defaultValue={fieldValue(state, "visibility", tx?.visibility ?? "shared")}>
            <option value="shared">Compartilhado com a família</option>
            <option value="private">Privado</option>
          </Select>
        </Field>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-3">
        {cardId ? (
          <p className="text-sm text-zinc-600">{tx?.status === "paid" ? "Fatura já paga." : "Fica pendente até o pagamento da fatura."}</p>
        ) : (
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="paid" checked={paid} onChange={(ev) => setPaid(ev.target.checked)} className="size-4 accent-brand-600" />
            {kind === "expense" ? "Já foi pago" : "Já foi recebido"}
          </label>
        )}
        {paid && !cardId && (
          <Field label={kind === "expense" ? "Data do pagamento" : "Data do recebimento"} htmlFor="paid_date">
            <Input id="paid_date" name="paid_date" type="date" defaultValue={fieldValue(state, "paid_date", tx?.paid_date ?? todayISO())} />
          </Field>
        )}
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="is_fixed" defaultChecked={tx?.is_fixed ?? false} className="size-4 accent-brand-600" />Fixa</label>
          {kind === "expense" && <label className="flex items-center gap-2"><input type="checkbox" name="is_essential" defaultChecked={tx?.is_essential ?? true} className="size-4 accent-brand-600" />Essencial</label>}
        </div>
      </div>

      {!editing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Repetir" htmlFor="repeat" hint="Gera os próximos lançamentos automaticamente.">
            <Select id="repeat" name="repeat" value={repeat} onChange={(ev) => { setRepeat(ev.target.value); if (ev.target.value) setInstallments(1); }}>
              <option value="">Não repetir</option>
              <option value="week">Toda semana</option>
              <option value="month">Todo mês</option>
              <option value="quarter">A cada 3 meses</option>
              <option value="semester">A cada 6 meses</option>
              <option value="year">Todo ano</option>
            </Select>
          </Field>
          {kind === "expense" && !repeat && (
            <Field label="Parcelas" htmlFor="installments" hint={installments > 1 && toCents(amount) > 0 ? `${installments}x de ${formatBRL(Math.floor(toCents(amount) / installments), { cents: true })} (valor total)` : "Informe o valor total da compra."}>
              <Input id="installments" name="installments" type="number" min={1} max={420} value={installments} onChange={(ev) => setInstallments(Math.max(1, Number(ev.target.value) || 1))} />
            </Field>
          )}
        </div>
      )}

      <Field label="Observações" htmlFor="notes">
        <Textarea id="notes" name="notes" defaultValue={fieldValue(state, "notes", tx?.notes ?? "")} maxLength={1000} />
      </Field>

      {duplicate && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Possível duplicidade: já existe “{duplicate.description}” de {formatBRL(duplicate.amount)} em {formatDate(duplicate.competence_date)}.
        </p>
      )}
      <p className="text-xs text-zinc-500">Comprovantes e notas fiscais poderão ser anexados quando a central de documentos for liberada (Fase 5).</p>

      <div className="flex justify-end gap-2">
        <Link href={back} className={buttonVariants({ variant: "outline" })}>Cancelar</Link>
        <SubmitButton pendingText="Salvando...">{editing ? "Salvar alterações" : "Salvar"}</SubmitButton>
      </div>
    </form>
  );
}
