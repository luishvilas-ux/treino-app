"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { requireAdmin, requireFamily } from "@/lib/dal";
import { centsToDecimal, toCents } from "@/lib/money";
import { isValidISODate } from "@/lib/dates";

const day = z.coerce.number().int().min(1, "Dia entre 1 e 31.").max(31, "Dia entre 1 e 31.");
const money = z.string().transform((v) => toCents(v)).refine((c) => Number.isFinite(c) && c > 0, "Informe um valor maior que zero.");
const date = z.string().refine(isValidISODate, "Data inválida.");
const optUuid = z.string().optional().transform((v) => (v ? v : null));

const cardSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome.").max(60),
  institution: z.string().trim().max(60).optional().transform((v) => v || null),
  credit_limit: z.string().transform((v) => (v.trim() ? toCents(v) : 0)).refine((c) => Number.isFinite(c) && c >= 0, "Limite inválido."),
  closing_day: day,
  due_day: day,
  holder_member_id: optUuid,
  default_account_id: optUuid,
});

export async function saveCard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = cardSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase, family } = await requireFamily();
  const v = parsed.data;
  const row = { ...v, family_id: family.id, credit_limit: centsToDecimal(v.credit_limit) };
  const id = String(formData.get("id") ?? "");
  const { error } = id
    ? await supabase.from("credit_cards").update(row).eq("id", id).eq("family_id", family.id)
    : await supabase.from("credit_cards").insert(row);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: id ? "Cartão atualizado. Faturas já criadas mantêm as datas originais." : "Cartão cadastrado." };
}

export async function archiveCard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const archived = formData.get("archived") === "1";
  const { error } = await supabase.from("credit_cards").update({ archived }).eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: archived ? "Cartão arquivado (histórico preservado)." : "Cartão reativado." };
}

/** Pagamento (total ou parcial) da fatura: saída de caixa, sem criar nova despesa. */
export async function payInvoice(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    invoice_id: z.string().uuid(),
    account_id: z.string().uuid("Escolha a conta de pagamento."),
    amount: money,
    paid_date: date,
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase } = await requireFamily();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("pay_invoice", {
    p_invoice: v.invoice_id, p_account: v.account_id, p_amount: centsToDecimal(v.amount), p_date: v.paid_date,
  });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  const settled = (data as { settled?: boolean } | null)?.settled;
  return { success: settled ? "Fatura paga. As compras dela foram marcadas como pagas." : "Pagamento parcial registrado." };
}

export async function reopenInvoice(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("reopen_invoice", { p_invoice: String(formData.get("invoice_id")) });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: "Pagamentos desfeitos. A fatura voltou a ficar em aberto." };
}

/** Estorno/crédito no cartão: abate da fatura em que cair. */
export async function addRefund(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    card_id: z.string().uuid(),
    description: z.string().trim().min(1, "Informe a descrição.").max(120),
    amount: money,
    competence_date: date,
    category_id: optUuid,
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase, family } = await requireFamily();
  const v = parsed.data;
  const { error } = await supabase.from("transactions").insert({
    family_id: family.id, kind: "refund", description: v.description, amount: centsToDecimal(v.amount),
    card_id: v.card_id, competence_date: v.competence_date, category_id: v.category_id, payment_method: "credit",
  });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: "Estorno registrado na fatura." };
}

/** Cancela as parcelas ainda não pagas de uma compra parcelada. */
export async function cancelInstallments(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireFamily();
  const { data, error } = await supabase.rpc("cancel_installments", {
    p_group: String(formData.get("group")), p_from_number: Number(formData.get("from") ?? 1),
  });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: `${data ?? 0} parcela(s) cancelada(s).` };
}
