import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { pickQuote } from "@/lib/workout/quotes";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Frase motivacional do professor para o fim do treino (sorteada, sempre a mesma para o
 * mesmo treino). null = sem frases ativas ou migração 006 não aplicada.
 */
export async function getFinishQuote(supabase: Supabase, trainerId: string | null, logId: string, opts: { self?: boolean } = {}) {
  if (!trainerId) return null;
  const [{ data: quotes }, { data: trainer }] = await Promise.all([
    supabase.from("motivational_quotes").select("text, author").eq("trainer_id", trainerId).eq("is_active", true).limit(500),
    supabase.from("profiles").select("full_name").eq("id", trainerId).maybeSingle(),
  ]);
  const q = pickQuote(quotes ?? [], logId);
  if (!q) return null;
  const first = trainer?.full_name?.split(" ")[0];
  // O treinador treinando não assina a frase para si mesmo.
  if (opts.self) return { text: q.text, signature: q.author || "" };
  return { text: q.text, signature: q.author || (first ? `${first}, seu treinador` : "Seu treinador") };
}
