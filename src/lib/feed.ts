import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { FeedPost } from "@/lib/database.types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Migração 008 ainda não aplicada (a função some do app em vez de quebrar). */
export const feedMissing = (code?: string) => ["PGRST202", "PGRST205", "42P01", "42883"].includes(code ?? "");

export const FEED_PAGE = 20;

export type FeedState = "unavailable" | { member: boolean };

/** O usuário participa do feed? ("unavailable" = migração 008 não aplicada) */
export async function getFeedState(supabase: Supabase, userId: string): Promise<FeedState> {
  const { data, error } = await supabase.from("feed_members").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) return feedMissing(error.code) ? "unavailable" : { member: false };
  return { member: !!data };
}

/** Treinos do feed (mais novos primeiro). Só traz o que é permitido mostrar. */
export async function getFeedPosts(supabase: Supabase, before?: string | null, limit = FEED_PAGE): Promise<FeedPost[]> {
  const { data, error } = await supabase.rpc("feed_posts", { p_before: before ?? null, p_limit: limit });
  if (error) return [];
  return data ?? [];
}

/** Participantes do grupo (só o treinador consegue listar os outros). */
export async function getFeedMembers(supabase: Supabase) {
  const { data } = await supabase.from("feed_members").select("user_id, joined_at").order("joined_at");
  const ids = (data ?? []).map((m) => m.user_id);
  if (!ids.length) return [];
  const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", ids);
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
  return (data ?? []).map((m) => ({ user_id: m.user_id, joined_at: m.joined_at, name: names.get(m.user_id) || "Aluno" }));
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "Alguém";
}
