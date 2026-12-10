"use server";

import { revalidatePath } from "next/cache";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { requireFamily } from "@/lib/dal";
import { addMonths } from "@/lib/dates";
import { centsToDecimal, toCents } from "@/lib/money";

function monthOf(formData: FormData) {
  const m = String(formData.get("month") ?? "");
  return /^\d{4}-(0[1-9]|1[0-2])-01$/.test(m) ? m : null;
}

/** Salva os valores planejados do mês (campo vazio ou zero remove o orçamento da categoria). */
export async function saveBudgets(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const month = monthOf(formData);
  if (!month) return { error: "Mês inválido." };
  const { supabase, family } = await requireFamily();
  const upserts: Array<{ family_id: string; category_id: string; month: string; amount: string }> = [];
  const removals: string[] = [];
  const fieldErrors: Record<string, string> = {};
  for (const [key, raw] of formData.entries()) {
    if (!key.startsWith("b_") || typeof raw !== "string") continue;
    const category_id = key.slice(2);
    if (!/^[0-9a-f-]{36}$/.test(category_id)) continue;
    if (!raw.trim()) { removals.push(category_id); continue; }
    const cents = toCents(raw);
    if (!Number.isFinite(cents) || cents < 0) { fieldErrors[key] = "Valor inválido."; continue; }
    if (cents === 0) removals.push(category_id);
    else upserts.push({ family_id: family.id, category_id, month, amount: centsToDecimal(cents) });
  }
  if (Object.keys(fieldErrors).length) return { error: "Corrija os valores destacados.", fieldErrors };
  if (upserts.length) {
    const { error } = await supabase.from("budgets").upsert(upserts, { onConflict: "family_id,category_id,month" });
    if (error) return { error: dbErrorMessage(error) };
  }
  if (removals.length) {
    const { error } = await supabase.from("budgets").delete().eq("family_id", family.id).eq("month", month).in("category_id", removals);
    if (error) return { error: dbErrorMessage(error) };
  }
  revalidatePath("/", "layout");
  return { success: "Orçamento salvo." };
}

/** Copia o orçamento do mês anterior (não sobrescreve o que já existe). */
export async function copyPreviousBudget(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const month = monthOf(formData);
  if (!month) return { error: "Mês inválido." };
  const { supabase, family } = await requireFamily();
  const { data, error } = await supabase.rpc("copy_budgets", { p_family: family.id, p_from: addMonths(month, -1), p_to: month });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return data ? { success: `${data} categoria(s) copiada(s) do mês anterior.` } : { error: "Nada para copiar: o mês anterior não tem orçamento (ou as categorias já estão definidas)." };
}

/** Repete o orçamento deste mês nos meses seguintes até dezembro (sem sobrescrever). */
export async function repeatBudgetUntilDecember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const month = monthOf(formData);
  if (!month) return { error: "Mês inválido." };
  const { supabase, family } = await requireFamily();
  let total = 0;
  for (let m = addMonths(month, 1); m.slice(0, 4) === month.slice(0, 4); m = addMonths(m, 1)) {
    const { data, error } = await supabase.rpc("copy_budgets", { p_family: family.id, p_from: month, p_to: m });
    if (error) return { error: dbErrorMessage(error) };
    total += Number(data ?? 0);
  }
  revalidatePath("/", "layout");
  return total ? { success: `Orçamento repetido nos próximos meses do ano (${total} valor(es) criados; meses já definidos foram mantidos).` } : { error: "Nada a repetir: os próximos meses já têm esses valores ou não há meses restantes no ano." };
}
