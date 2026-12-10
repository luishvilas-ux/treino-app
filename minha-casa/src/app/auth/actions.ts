"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { zodToState, type ActionState } from "@/lib/action-state";
import { safeInternalPath } from "@/lib/utils";

async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const email = z.string().trim().toLowerCase().email("Informe um e-mail válido.");
const strongPassword = z
  .string()
  .min(8, "A senha precisa ter pelo menos 8 caracteres.")
  .regex(/[A-Za-z]/, "Use pelo menos uma letra.")
  .regex(/\d/, "Use pelo menos um número.");

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ email, password: z.string().min(1, "Informe a senha.") }).safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.status === 429) return { error: "Muitas tentativas. Aguarde alguns minutos." };
    return { error: error.code === "email_not_confirmed" ? "Confirme seu e-mail antes de entrar." : "E-mail ou senha incorretos." };
  }
  redirect(safeInternalPath(formData.get("next")) ?? "/");
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      name: z.string().trim().min(2, "Informe seu nome.").max(60),
      email,
      password: strongPassword,
      confirm: z.string(),
      consent: z.literal("on", { message: "É preciso concordar com o uso dos dados." }),
    })
    .refine((d) => d.password === d.confirm, { message: "As senhas não conferem.", path: ["confirm"] })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);

  const supabase = await createClient();
  const next = safeInternalPath(formData.get("next")) ?? "/";
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.name },
      emailRedirectTo: `${await siteUrl()}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    if (error.status === 429) return { error: "Muitas tentativas. Aguarde alguns minutos." };
    if (error.code === "weak_password") return { error: "Senha fraca. Use letras, números e pelo menos 8 caracteres." };
    return { error: "Não foi possível criar a conta agora. Tente novamente." };
  }
  if (data.session) redirect(next);
  // Confirmação de e-mail ativada: mesma mensagem exista ou não a conta (não revela cadastros).
  return { success: "Enviamos um link de confirmação para o seu e-mail. Abra-o para ativar a conta." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** Encerra a sessão em todos os aparelhos (controle de sessões). */
export async function signOutEverywhere() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "global" });
  redirect("/login?saida=todos");
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ email }).safeParse({ email: formData.get("email") });
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteUrl()}/auth/confirm?next=/redefinir-senha`,
  });
  if (error?.status === 429) return { error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };
  return { success: "Se este e-mail estiver cadastrado, você receberá um link para criar uma nova senha." };
}

export async function updatePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ password: strongPassword, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { message: "As senhas não conferem.", path: ["confirm"] })
    .safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return zodToState(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      error: error.code === "same_password" ? "A nova senha precisa ser diferente da atual." : "Não foi possível alterar a senha. Solicite um novo link.",
    };
  }
  redirect("/?senha=alterada");
}
