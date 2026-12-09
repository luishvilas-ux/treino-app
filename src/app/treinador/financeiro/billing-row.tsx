"use client";

import { useState, useTransition } from "react";
import { Check, Pencil, Undo2 } from "lucide-react";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { formatMoney, type PaymentStatus } from "@/lib/billing";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { markPaid, saveBilling, unmarkPaid } from "./actions";

export type BillingRowData = {
  studentId: string;
  name: string;
  fee: number | null;
  dueDay: number | null;
  status: PaymentStatus;
  paidOn: string | null;
  paidAmount: number | null;
};

const STATUS: Record<PaymentStatus, { label: string; tone: "success" | "danger" | "warning" | "neutral" }> = {
  paid: { label: "Pago", tone: "success" },
  late: { label: "Atrasado", tone: "danger" },
  open: { label: "Em aberto", tone: "warning" },
  none: { label: "Sem valor definido", tone: "neutral" },
};

export function BillingRow({ row, month }: { row: BillingRowData; month: string }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionState>) =>
    startTransition(async () => {
      setError(undefined);
      const r = await fn();
      if (r.error) setError(r.error);
    });
  const s = STATUS[row.status];

  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{row.name}</p>
        <p className="text-sm text-zinc-500">
          {row.fee !== null ? `${formatMoney(row.fee)} · vence dia ${row.dueDay}` : "Defina o valor para controlar"}
          {row.status === "paid" && row.paidOn && ` · pago em ${formatDate(row.paidOn)}`}
          {row.status === "paid" && row.paidAmount !== null && row.paidAmount !== row.fee && ` (${formatMoney(row.paidAmount)})`}
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={s.tone}>{s.label}</Badge>
        {row.status === "paid" ? (
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => unmarkPaid(row.studentId, month))}>
            <Undo2 /> Desfazer
          </Button>
        ) : (
          row.fee !== null && (
            <Button size="sm" disabled={pending} onClick={() => run(() => markPaid(row.studentId, month))}>
              <Check /> Marcar pago
            </Button>
          )
        )}
        <Button variant="outline" size="sm" onClick={() => setEditing(true)} aria-label={`Editar mensalidade de ${row.name}`}>
          <Pencil /> {row.fee === null ? "Definir valor" : "Editar"}
        </Button>
      </div>
      <Modal open={editing} onClose={() => setEditing(false)} title={`Mensalidade de ${row.name}`}>
        <BillingForm row={row} onDone={() => setEditing(false)} />
      </Modal>
    </li>
  );
}

function BillingForm({ row, onDone }: { row: BillingRowData; onDone: () => void }) {
  const [state, action] = useFormAction(saveBilling.bind(null, row.studentId), onDone);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state.error ? state : undefined} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor (R$)" htmlFor="monthly_fee" error={fe.monthly_fee}>
          <Input id="monthly_fee" name="monthly_fee" inputMode="decimal" defaultValue={fieldValue(state, "monthly_fee", row.fee)} placeholder="Ex.: 250" />
        </Field>
        <Field label="Dia do vencimento" htmlFor="due_day" error={fe.due_day} hint="De 1 a 28">
          <Input id="due_day" name="due_day" type="number" inputMode="numeric" min={1} max={28} defaultValue={fieldValue(state, "due_day", row.dueDay ?? 10)} />
        </Field>
      </div>
      <SubmitButton className="self-end" pendingText="Salvando...">
        Salvar
      </SubmitButton>
    </form>
  );
}
