import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Family, Member, Profile } from "@/lib/types";

/**
 * Camada de acesso a dados (DAL): o único lugar que decide quem é o usuário e
 * qual família está ativa. Toda página/ação protegida chama requireFamily().
 * O RLS no banco é a segunda barreira (e a definitiva).
 */

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (!userId) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>();
  return { supabase, userId, email: (data?.claims?.email as string | undefined) ?? "", profile };
});

export async function requireUser() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export type FamilyContext = Awaited<ReturnType<typeof loadFamily>>;

const loadFamily = cache(async () => {
  const s = await requireUser();
  const { data: memberships } = await s.supabase
    .from("family_members")
    .select("*, families(*)")
    .eq("user_id", s.userId)
    .eq("active", true)
    .returns<Array<Member & { families: Family }>>();
  const list = memberships ?? [];
  if (list.length === 0) return null;
  const current = list.find((m) => m.family_id === s.profile?.active_family_id) ?? list[0];
  return {
    ...s,
    family: current.families,
    member: current as Member,
    isAdmin: current.role === "admin",
    families: list.map((m) => m.families),
  };
});

/** Usuário logado e com família. Sem família → tela de boas-vindas. */
export async function requireFamily() {
  const ctx = await loadFamily();
  if (!ctx) redirect("/bem-vindo");
  return ctx;
}

export async function requireAdmin() {
  const ctx = await requireFamily();
  if (!ctx.isAdmin) redirect("/?erro=permissao");
  return ctx;
}

/** Acesso a um módulo (administrador sempre; integrante conforme permissões). */
export function canAccess(member: Member, module: string) {
  return member.role === "admin" || member.permissions?.[module] !== false;
}

/** Preferências de exibição (cookies: valem antes do primeiro carregamento). */
export async function getUiPrefs() {
  const c = await cookies();
  const theme = c.get("theme")?.value;
  return {
    theme: (theme === "light" || theme === "dark" ? theme : "system") as "light" | "dark" | "system",
    hideValues: c.get("hide_values")?.value === "1",
  };
}
