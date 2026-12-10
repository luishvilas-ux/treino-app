"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { requireFamily } from "@/lib/dal";
import { centsToDecimal, toCents } from "@/lib/money";
import { isValidISODate, todayISO } from "@/lib/dates";

const money = z
  .string()
  .transform((v) => toCents(v))
  .refine((c) => Number.isFinite(c) && c > 0, "Informe um valor maior que zero.");
const date = z.string().refine(isValidISODate, "Data inválida.");
const optDate = z.string().optional().transform((v) => (v ? v : null)).refine((v) => v === null || isValidISODate(v), "Data inválida.");
const optUuid = z.string().optional().transform((v) => (v ? v : null));

const txSchema = z.object({
  kind: z.enum(["income", "expense", "refund"]),
  description: z.string().trim().min(1, "Informe a descrição.").max(120),
  amount: money,
  category_id: optUuid,
  account_id: optUuid,
  card_id: optUuid,
  member_id: optUuid,
  payment_method: z.enum(["", "pix", "debit", "credit", "cash", "boleto", "transfer", "auto_debit", "other"]).default("").transform((v) => v || null),
  competence_date: date,
  due_date: optDate,
  paid: z.string().optional(),
  paid_date: optDate,
  is_fixed: z.string().optional(),
  is_essential: z.string().optional(),
  visibility: z.enum(["shared", "private"]),
  notes: z.string().trim().max(1000).optional().transform((v) => v || null),
  installments: z.coerce.number().int().min(1).max(420).default(1),
  repeat: z.enum(["", "week", "month", "quarter", "semester", "year"]).default(""),
});

const REPEAT: Record<string, { unit: string; count: number }> = {
  week: { unit: "week", count: 1 }, month: { unit: "month", count: 1 }, quarter: { unit: "month", count: 3 },
  semester: { unit: "month", count: 6 }, year: { unit: "year", count: 1 },
};

function backTo(formData: FormData) {
  const b = String(formData.get("back") ?? "");
  return b.startsWith("/financeiro/lancamentos") || b.startsWith("/financeiro/cartoes") ? b : "/financeiro/lancamentos";
}
function withOk(url: string, ok: string) {
  return `${url}${url.includes("?") ? "&" : "?"}ok=${ok}`;
}

export async function saveTransaction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = txSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const v = parsed.data;
  const { supabase, family } = await requireFamily();
  const id = String(formData.get("id") ?? "");
  // Compra no cartão: entra na fatura (o banco define vencimento e situação).
  const card = v.kind !== "income" ? v.card_id : null;
  const paid = !card && v.paid === "on";
  if (paid && !v.account_id) return { error: "Para marcar como pago/recebido, escolha a conta.", fieldErrors: { account_id: "Escolha a conta." } };

  const row = {
    family_id: family.id,
    kind: v.kind,
    description: v.description,
    amount: centsToDecimal(v.amount),
    category_id: v.category_id,
    account_id: card ? null : v.account_id,
    card_id: card,
    member_id: v.member_id,
    payment_method: card ? "credit" : v.payment_method,
    competence_date: v.competence_date,
    due_date: v.due_date ?? v.competence_date,
    status: paid ? "paid" : "pending",
    paid_date: paid ? (v.paid_date ?? todayISO()) : null,
    is_fixed: v.is_fixed === "on" || Boolean(v.repeat),
    is_essential: v.is_essential === "on",
    visibility: v.visibility,
    notes: v.notes,
  };

  if (id) {
    const { error } = await supabase.from("transactions").update(row).eq("id", id).eq("family_id", family.id);
    if (error) return { error: dbErrorMessage(error) };
  } else if (v.repeat) {
    // Recorrência: cria o modelo e gera as ocorrências (sem duplicar).
    const r = REPEAT[v.repeat];
    const { data: rec, error } = await supabase.from("recurrences").insert({
      family_id: family.id, kind: v.kind, description: v.description, amount: row.amount,
      category_id: v.category_id, account_id: row.account_id, card_id: card, member_id: v.member_id,
      payment_method: row.payment_method, is_essential: row.is_essential, interval_unit: r.unit,
      interval_count: r.count, start_date: row.due_date, notes: v.notes, visibility: v.visibility,
    }).select("id").single();
    if (error) return { error: dbErrorMessage(error) };
    const gen = await supabase.rpc("generate_recurrences", { p_family: family.id });
    if (gen.error) return { error: dbErrorMessage(gen.error) };
    if (paid) {
      await supabase.from("transactions").update({ status: "paid", paid_date: row.paid_date })
        .eq("recurrence_id", rec.id).eq("occurrence_date", row.due_date);
    }
  } else if (v.installments > 1) {
    if (v.kind !== "expense") return { error: "Parcelamento disponível apenas para despesas." };
    const { error } = await supabase.rpc("create_installments", {
      p: {
        family_id: family.id, description: v.description, amount: centsToDecimal(v.amount), installments: v.installments,
        category_id: v.category_id, account_id: row.account_id, card_id: card, member_id: v.member_id, payment_method: row.payment_method,
        competence_date: v.competence_date, due_date: row.due_date, is_essential: row.is_essential, notes: v.notes, visibility: v.visibility,
      },
    });
    if (error) return { error: dbErrorMessage(error) };
  } else {
    const { error } = await supabase.from("transactions").insert(row);
    if (error) return { error: dbErrorMessage(error) };
  }
  revalidatePath("/", "layout");
  redirect(withOk(backTo(formData), "salvo"));
}

export async function deleteTransaction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const id = String(formData.get("id"));
  const scope = String(formData.get("scope") ?? "one");
  let q = supabase.from("transactions").delete({ count: "exact" }).eq("family_id", family.id);
  if (scope === "group") {
    const { data: t } = await supabase.from("transactions").select("installment_group_id").eq("id", id).single();
    if (!t?.installment_group_id) return { error: "Lançamento não é parcelado." };
    q = q.eq("installment_group_id", t.installment_group_id).neq("status", "paid");
  } else {
    q = q.eq("id", id);
  }
  const { error, count } = await q;
  if (error) return { error: dbErrorMessage(error) };
  if (!count) return { error: "Não foi possível excluir: o lançamento não existe ou você não tem permissão (apenas quem criou ou um administrador)." };
  revalidatePath("/", "layout");
  redirect(withOk(backTo(formData), "excluido"));
}

export async function markPaid(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const id = String(formData.get("id"));
  const account_id = String(formData.get("account_id") ?? "");
  if (!account_id) return { error: "Escolha a conta." };
  const { error } = await supabase.from("transactions")
    .update({ status: "paid", paid_date: todayISO(), account_id })
    .eq("id", id).eq("family_id", family.id).is("card_id", null);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: "Marcado como pago." };
}

/** Altera esta e as próximas ocorrências de uma recorrência. */
export async function updateRecurrenceFrom(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireFamily();
  const amount = toCents(String(formData.get("amount") ?? ""));
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Valor inválido." };
  const { error } = await supabase.rpc("split_recurrence", {
    p_recurrence: String(formData.get("recurrence_id")),
    p_from: String(formData.get("from")),
    p_patch: { amount: centsToDecimal(amount), description: String(formData.get("description") ?? "") || undefined },
  });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  redirect(withOk(backTo(formData), "salvo"));
}

/** Encerra uma recorrência (ocorrências futuras pendentes são removidas). */
export async function stopRecurrence(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const rec = String(formData.get("recurrence_id"));
  const from = String(formData.get("from"));
  const { error } = await supabase.from("recurrences").update({ end_date: from, active: true }).eq("id", rec).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  await supabase.from("transactions").delete().eq("recurrence_id", rec).eq("status", "pending").gt("occurrence_date", from);
  revalidatePath("/", "layout");
  redirect(withOk(backTo(formData), "salvo"));
}

// ------------------------------- Contas ------------------------------------
const accountSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome.").max(60),
  type: z.enum(["checking", "savings", "wallet", "cash", "investment"]),
  institution: z.string().trim().max(60).optional().transform((v) => v || null),
  initial_balance: z.string().transform((v) => (v.trim() ? toCents(v) : 0)).refine(Number.isFinite, "Valor inválido."),
  initial_balance_date: date,
  include_in_total: z.string().optional(),
  visibility: z.enum(["shared", "private"]),
});

export async function saveAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = accountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase, family } = await requireFamily();
  const v = parsed.data;
  const row = { ...v, family_id: family.id, initial_balance: centsToDecimal(v.initial_balance), include_in_total: v.include_in_total === "on" };
  const id = String(formData.get("id") ?? "");
  const { error } = id
    ? await supabase.from("accounts").update(row).eq("id", id).eq("family_id", family.id)
    : await supabase.from("accounts").insert(row);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: "Conta salva." };
}

export async function archiveAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const archived = formData.get("archived") === "1";
  const { error } = await supabase.from("accounts").update({ archived }).eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: archived ? "Conta arquivada (histórico preservado)." : "Conta reativada." };
}

export async function createTransfer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    from_account_id: z.string().uuid("Escolha a conta de origem."),
    to_account_id: z.string().uuid("Escolha a conta de destino."),
    amount: money,
    transfer_date: date,
    description: z.string().trim().max(120).optional(),
  }).refine((d) => d.from_account_id !== d.to_account_id, { message: "Escolha contas diferentes.", path: ["to_account_id"] })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase, family } = await requireFamily();
  const { error } = await supabase.from("transfers").insert({ ...parsed.data, amount: centsToDecimal(parsed.data.amount), family_id: family.id });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: "Transferência registrada. Ela não conta como receita nem despesa." };
}

export async function deleteTransfer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const { error, count } = await supabase.from("transfers").delete({ count: "exact" }).eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  if (!count) return { error: "Sem permissão para excluir esta transferência." };
  revalidatePath("/", "layout");
  return { success: "Transferência excluída." };
}
