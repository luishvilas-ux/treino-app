"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation/common";
import { answersSchema, missingRequired, normalizeAnswers } from "@/lib/questionnaire/core";

export type SaveQuestionnaireResult = { ok: true } | { ok: false; error: string; missing?: string[] };

/** Salva as respostas do aluno logado. Só funciona enquanto o questionário está pendente. */
export async function saveQuestionnaire(id: string, raw: unknown): Promise<SaveQuestionnaireResult> {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "student") return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  if (!profile.is_active) return { ok: false, error: "Seu acesso está desativado. Fale com seu treinador." };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Questionário inválido." };

  const parsed = answersSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Algumas respostas estão em formato inválido. Confira e tente de novo." };

  const supabase = await createClient();
  const { data: row } = await supabase
    .from("student_questionnaires")
    .select("id, kind, status")
    .eq("id", id)
    .eq("student_id", profile.id)
    .maybeSingle();
  if (!row) return { ok: false, error: "Questionário não encontrado." };
  if (row.status !== "pendente") return { ok: false, error: "Este questionário já foi respondido." };

  const answers = normalizeAnswers(row.kind, parsed.data);
  const missing = missingRequired(row.kind, answers);
  if (missing.length) return { ok: false, error: "Faltam respostas obrigatórias.", missing };

  const { error } = await supabase.from("student_questionnaires").update({ answers }).eq("id", id).eq("status", "pendente");
  if (error) return { ok: false, error: "Não foi possível enviar agora. Tente de novo." };

  revalidatePath("/aluno");
  revalidatePath("/treinador", "layout");
  return { ok: true };
}
