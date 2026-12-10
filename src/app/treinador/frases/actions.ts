"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { uuid } from "@/lib/validation/common";
import { STARTER_QUOTES } from "@/lib/workout/quotes";

const MISSING = "Para usar as frases, rode no Supabase a migração 006_frases.sql.";
const missing = (code?: string) => ["PGRST205", "42P01"].includes(code ?? "");
const fail = (error: { code?: string; message?: string }) => ({ error: missing(error.code) ? MISSING : dbErrorMessage(error) });

const schema = z.object({
  text: z.string().trim().min(3, "Escreva a frase (pelo menos 3 letras).").max(280, "A frase pode ter até 280 caracteres."),
  author: z.string().trim().max(80, "O autor pode ter até 80 caracteres.").transform((v) => v || null),
});

function parse(formData: FormData) {
  return schema.safeParse({ text: formData.get("text") ?? "", author: formData.get("author") ?? "" });
}

export async function addQuote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.from("motivational_quotes").insert(parsed.data);
  if (error) return fail(error);
  revalidatePath("/treinador/frases");
  return { success: "Frase adicionada!" };
}

export async function updateQuote(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!uuid.safeParse(id).success) return { error: "Frase inválida." };
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.from("motivational_quotes").update(parsed.data).eq("id", id);
  if (error) return fail(error);
  revalidatePath("/treinador/frases");
  return { success: "Frase atualizada." };
}

export async function setQuoteActive(id: string, active: boolean): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!uuid.safeParse(id).success) return { error: "Frase inválida." };
  const { error } = await supabase.from("motivational_quotes").update({ is_active: active }).eq("id", id);
  if (error) return fail(error);
  revalidatePath("/treinador/frases");
  return {};
}

export async function deleteQuote(id: string): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!uuid.safeParse(id).success) return { error: "Frase inválida." };
  const { error } = await supabase.from("motivational_quotes").delete().eq("id", id);
  if (error) return fail(error);
  revalidatePath("/treinador/frases");
  return {};
}

/** Adiciona o pacote de frases prontas (pula as que já existem com o mesmo texto). */
export async function addStarterQuotes(): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  const { data: existing, error: readError } = await supabase.from("motivational_quotes").select("text");
  if (readError) return fail(readError);
  const have = new Set((existing ?? []).map((q) => q.text.trim().toLowerCase()));
  const rows = STARTER_QUOTES.filter((t) => !have.has(t.toLowerCase())).map((text) => ({ text }));
  if (!rows.length) return { success: "Você já tem todas as frases prontas." };
  const { error } = await supabase.from("motivational_quotes").insert(rows);
  if (error) return fail(error);
  revalidatePath("/treinador/frases");
  return { success: `${rows.length} frases adicionadas. Edite ou pause as que quiser.` };
}
