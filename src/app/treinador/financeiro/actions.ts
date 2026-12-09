"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, requiredNumber, uuid } from "@/lib/validation/common";
import { monthStart } from "@/lib/billing";
import { todayBR } from "@/lib/utils";

function revalidate() {
  revalidatePath("/treinador", "layout");
}

const billingSchema = z.object({
  monthly_fee: requiredNumber({ min: 0, max: 100000, label: "Valor" }),
  due_day: requiredNumber({ min: 1, max: 28, int: true, label: "Dia do vencimento" }),
});

export async function saveBilling(studentId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!uuid.safeParse(studentId).success) return { error: "Aluno inválido." };
  const parsed = billingSchema.safeParse(formToObject(formData, ["monthly_fee", "due_day"]));
  if (!parsed.success) return zodToState(parsed.error);
  const { error } = await supabase
    .from("student_billing")
    .upsert({ student_id: studentId, ...parsed.data, active: true });
  if (error) return { error: dbErrorMessage(error) };
  revalidate();
  return { success: "Mensalidade salva." };
}

const monthRe = /^\d{4}-\d{2}$/;

export async function markPaid(studentId: string, month: string): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!monthRe.test(month)) return { error: "Mês inválido." };
  const { data: billing } = await supabase.from("student_billing").select("monthly_fee").eq("student_id", studentId).maybeSingle();
  if (!billing) return { error: "Defina o valor da mensalidade antes." };
  const { error } = await supabase
    .from("payments")
    .upsert(
      { student_id: studentId, reference_month: monthStart(month), amount: billing.monthly_fee, paid_on: todayBR() },
      { onConflict: "student_id,reference_month" },
    );
  if (error) return { error: dbErrorMessage(error) };
  revalidate();
  return { success: "Pagamento registrado." };
}

export async function unmarkPaid(studentId: string, month: string): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!monthRe.test(month)) return { error: "Mês inválido." };
  const { error } = await supabase.from("payments").delete().eq("student_id", studentId).eq("reference_month", monthStart(month));
  if (error) return { error: dbErrorMessage(error) };
  revalidate();
  return { success: "Pagamento desfeito." };
}
