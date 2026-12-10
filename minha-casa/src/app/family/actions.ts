"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { requireAdmin, requireFamily, requireUser } from "@/lib/dal";
import { MODULES } from "@/lib/types";

export async function createFamily(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      family: z.string().trim().min(2, "Dê um nome à família (ex.: Casa da Bia).").max(80),
      name: z.string().trim().min(1, "Como você quer ser chamado(a)?").max(60),
    })
    .safeParse({ family: formData.get("family"), name: formData.get("name") });
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("create_family", { p_name: parsed.data.family, p_display_name: parsed.data.name });
  if (error) return { error: dbErrorMessage(error) };
  redirect("/?bemvindo=1");
}

export async function acceptInvitation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const token = String(formData.get("token") ?? "");
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error) return { error: dbErrorMessage(error) };
  redirect("/?bemvindo=1");
}

export async function switchFamily(formData: FormData) {
  const { supabase, userId, families } = await requireFamily();
  const id = String(formData.get("family_id"));
  if (!families.some((f) => f.id === id)) return;
  await supabase.from("profiles").update({ active_family_id: id }).eq("id", userId);
  redirect("/");
}

export async function renameFamily(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const name = z.string().trim().min(2, "Nome muito curto.").max(80).safeParse(formData.get("name"));
  if (!name.success) return zodToState(name.error);
  const { supabase, family } = await requireAdmin();
  const { error } = await supabase.from("families").update({ name: name.data }).eq("id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { success: "Nome atualizado." };
}

export async function inviteMember(_prev: ActionState, formData: FormData): Promise<ActionState & { link?: string }> {
  const parsed = z
    .object({
      email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
      role: z.enum(["admin", "member"]),
      display_name: z.string().trim().max(60).optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase, family } = await requireAdmin();
  const { data: token, error } = await supabase.rpc("create_invitation", {
    p_family: family.id, p_email: parsed.data.email, p_role: parsed.data.role, p_display_name: parsed.data.display_name || null,
  });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/familia");
  // O token só é mostrado agora (no banco fica apenas o hash).
  return { success: "Convite criado. Copie o link e envie para a pessoa (válido por 7 dias).", link: `/convite/${token}` };
}

export async function revokeInvitation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireAdmin();
  const { error } = await supabase.from("family_invitations").update({ revoked_at: new Date().toISOString() })
    .eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/familia");
  return { success: "Convite cancelado." };
}

/** Integrante sem login (ex.: filhos), para atribuir tarefas e despesas. */
export async function addDependent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const name = z.string().trim().min(1, "Informe o nome.").max(60).safeParse(formData.get("display_name"));
  if (!name.success) return zodToState(name.error);
  const { supabase, family } = await requireAdmin();
  const { error } = await supabase.from("family_members").insert({ family_id: family.id, display_name: name.data, role: "member" });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/familia");
  return { success: "Integrante adicionado." };
}

export async function updateMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireAdmin();
  const id = String(formData.get("id"));
  const permissions: Record<string, boolean> = {};
  for (const key of Object.keys(MODULES)) permissions[key] = formData.get(`perm_${key}`) === "on";
  const role = formData.get("role") === "admin" ? "admin" : "member";
  const display_name = String(formData.get("display_name") ?? "").trim();
  if (!display_name) return { error: "Informe o nome." };
  const { error } = await supabase.from("family_members").update({ role, permissions, display_name })
    .eq("id", id).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/familia");
  return { success: "Integrante atualizado." };
}

export async function deactivateMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family, member } = await requireAdmin();
  const id = String(formData.get("id"));
  if (id === member.id) return { error: "Você não pode remover a si mesmo. Use “Sair da família”." };
  const { error } = await supabase.from("family_members").update({ active: false }).eq("id", id).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/familia");
  return { success: "Acesso removido. O histórico de lançamentos foi preservado." };
}

export async function leaveFamily(): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const { error } = await supabase.rpc("leave_family", { p_family: family.id });
  if (error) return { error: dbErrorMessage(error) };
  redirect("/");
}

export async function updateFamilySettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireAdmin();
  const keys = ["bill", "invoice", "vehicle_maintenance", "vehicle_document", "event", "task", "warranty", "document", "goal"];
  const alert_days: Record<string, number> = {};
  for (const k of keys) {
    const v = Number(formData.get(`alert_${k}`));
    if (!Number.isInteger(v) || v < 0 || v > 90) return { error: "Antecedência deve ser entre 0 e 90 dias." };
    alert_days[k] = v;
  }
  const { error } = await supabase.from("family_settings").update({ alert_days }).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/configuracoes");
  return { success: "Preferências de alerta salvas." };
}
