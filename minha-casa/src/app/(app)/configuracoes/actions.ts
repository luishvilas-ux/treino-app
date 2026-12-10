"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { requireAdmin, requireFamily } from "@/lib/dal";

export async function addCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    name: z.string().trim().min(1, "Informe o nome.").max(60),
    kind: z.enum(["income", "expense"]),
    parent_id: z.string().optional().transform((v) => v || null),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase, family } = await requireFamily();
  const { error } = await supabase.from("categories").insert({ ...parsed.data, family_id: family.id });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/configuracoes");
  return { success: "Categoria criada." };
}

export async function updateCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    id: z.string().uuid(),
    name: z.string().trim().min(1, "Informe o nome.").max(60),
    color: z.string().regex(/^#[0-9a-f]{6}$/i, "Cor inválida.").optional().or(z.literal("")).transform((v) => v || null),
    icon: z.string().regex(/^[a-z0-9-]{1,40}$/).optional().or(z.literal("")).transform((v) => v || null),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase, family } = await requireAdmin();
  const { id, ...row } = parsed.data;
  const { error, count } = await supabase.from("categories").update(row, { count: "exact" }).eq("id", id).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  if (!count) return { error: "Categoria não encontrada." };
  revalidatePath("/", "layout");
  return { success: "Categoria atualizada. O histórico passa a exibir o novo nome." };
}

export async function toggleCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireAdmin();
  const { error } = await supabase.from("categories").update({ archived: formData.get("archived") === "1" })
    .eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/configuracoes");
  return {};
}

export async function savePreferences(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, userId } = await requireFamily();
  const full_name = String(formData.get("full_name") ?? "").trim().slice(0, 80);
  const { error } = await supabase.from("profiles").update({ full_name }).eq("id", userId);
  if (error) return { error: dbErrorMessage(error) };
  return { success: "Perfil salvo." };
}
