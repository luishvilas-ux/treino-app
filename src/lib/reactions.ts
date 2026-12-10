import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Emojis aceitos (o banco confere a mesma lista). */
export const REACTION_EMOJIS = ["👏", "💪", "🔥", "🏆", "👍", "❤️"] as const;

export type Reaction = { emoji: string | null; message: string | null; updated_at: string };

const missing = (code?: string) => ["PGRST205", "42P01"].includes(code ?? "");

/**
 * Reação do professor a um treino. "unavailable" = migração 005 ainda não aplicada
 * (a funcionalidade fica escondida). O RLS garante quem pode ver.
 */
export async function getReaction(supabase: Supabase, logId: string): Promise<Reaction | null | "unavailable"> {
  const { data, error } = await supabase
    .from("workout_reactions")
    .select("emoji, message, updated_at")
    .eq("workout_log_id", logId)
    .maybeSingle();
  if (error) return missing(error.code) ? "unavailable" : null;
  return data;
}

/** Reações de vários treinos (para marcar a lista do histórico). */
export async function getReactionsFor(supabase: Supabase, logIds: string[]) {
  const map = new Map<string, Reaction>();
  if (!logIds.length) return map;
  const { data } = await supabase
    .from("workout_reactions")
    .select("workout_log_id, emoji, message, updated_at")
    .in("workout_log_id", logIds);
  for (const r of data ?? []) map.set(r.workout_log_id, r);
  return map;
}
