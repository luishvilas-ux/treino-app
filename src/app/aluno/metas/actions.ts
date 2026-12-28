"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAthlete } from "@/lib/dal";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { feedMissing } from "@/lib/feed";
import { uuid } from "@/lib/validation/common";

const MISSING = "As metas ainda não foram ativadas. Rode a migração 009 no Supabase.";

const goalSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("weekly_workouts"),
    target: z.coerce.number().int("Use um número inteiro.").min(1, "Mínimo 1.").max(7, "No máximo 7 por semana."),
  }),
  z.object({
    kind: z.literal("exercise_load"),
    exercise_id: uuid,
    target: z.coerce
      .number({ message: "Informe a carga." })
      .positive("A carga precisa ser maior que zero.")
      .max(500, "Carga muito alta."),
  }),
]);

export async function addGoal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireAthlete();
  const raw = Object.fromEntries(formData.entries());
  const parsed = goalSchema.safeParse({ ...raw, target: String(raw.target ?? "").replace(",", ".") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os campos." };
  const goal = parsed.data;

  let exercise_name: string | null = null;
  if (goal.kind === "exercise_load") {
    const { data: ex } = await supabase.from("exercises").select("name").eq("id", goal.exercise_id).maybeSingle();
    if (!ex) return { error: "Escolha um exercício da sua ficha." };
    exercise_name = ex.name;
  }
  const { error } = await supabase.from("student_goals").insert({
    student_id: profile.id,
    created_by: profile.id,
    kind: goal.kind,
    target: Math.round(goal.target * 10) / 10,
    exercise_id: goal.kind === "exercise_load" ? goal.exercise_id : null,
    exercise_name,
  });
  if (error) {
    if (feedMissing(error.code)) return { error: MISSING };
    if (error.message?.includes("Limite")) return { error: "Você já tem 4 metas. Apague uma para criar outra." };
    return { error: dbErrorMessage(error) };
  }
  revalidatePath("/aluno", "layout");
  return { success: "Meta criada! Ela aparece no Início." };
}

export async function deleteGoal(id: string): Promise<ActionState> {
  const { profile, supabase } = await requireAthlete();
  if (!uuid.safeParse(id).success) return { error: "Meta inválida." };
  const { error } = await supabase.from("student_goals").delete().eq("id", id).eq("student_id", profile.id);
  if (error) return { error: feedMissing(error.code) ? MISSING : dbErrorMessage(error) };
  revalidatePath("/aluno", "layout");
  return { success: "Meta apagada." };
}
