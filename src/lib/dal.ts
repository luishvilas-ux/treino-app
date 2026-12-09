import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/database.types";

/**
 * Camada de acesso a dados (DAL): o único lugar que decide "quem é o usuário
 * logado". Toda página e Server Action protegida chama requireTrainer() ou
 * requireStudent(). O RLS no banco é a segunda barreira.
 */

/** Perfil do usuário logado (ou null). Memoizado por requisição. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).single();
  return profile ?? null;
});

export function homePathFor(profile: Pick<Profile, "role"> | null) {
  if (!profile) return "/login";
  return profile.role === "trainer" ? "/treinador" : "/aluno";
}

/** Garante treinador ativo. Retorna o perfil e um cliente Supabase (RLS). */
export async function requireTrainer() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.role !== "trainer") redirect("/aluno");
  if (!profile.is_active) redirect("/login?erro=inativo");
  const supabase = await createClient();
  return { profile, supabase };
}

/** Garante aluno logado (ativo ou não: a tela do aluno trata o inativo). */
export async function requireStudent() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.role !== "student") redirect("/treinador");
  const supabase = await createClient();
  return { profile, supabase };
}
