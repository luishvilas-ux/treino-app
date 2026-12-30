"use server";
/* eslint-disable @typescript-eslint/no-unused-vars -- assinatura exigida pelo ActionForm */

import { revalidatePath } from "next/cache";
import { requireTrainer } from "@/lib/dal";
import { dbErrorMessage, type ActionState } from "@/lib/action-state";
import { uuid } from "@/lib/validation/common";
import { isKind } from "@/lib/questionnaire/core";

const MISSING = "O módulo de questionários ainda não foi instalado no banco. Rode a migração 010 no Supabase (SQL Editor).";
const missing = (code?: string) => ["PGRST205", "42P01"].includes(code ?? "");

function refresh(studentId: string) {
  revalidatePath(`/treinador/alunos/${studentId}/questionario`);
  revalidatePath(`/treinador/alunos/${studentId}`);
}

/** Cria um questionário pendente para o aluno responder. */
export async function sendQuestionnaire(studentId: string, kind: string, _prev: ActionState): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  if (!uuid.safeParse(studentId).success || !isKind(kind)) return { error: "Pedido inválido." };

  const { data: student } = await supabase.from("profiles").select("id").eq("id", studentId).eq("role", "student").maybeSingle();
  if (!student) return { error: "Aluno não encontrado." };

  const { error } = await supabase.from("student_questionnaires").insert({ student_id: studentId, trainer_id: profile.id, kind });
  if (error) {
    if (missing(error.code)) return { error: MISSING };
    if (error.code === "23505") return { error: "Já existe um questionário deste tipo aguardando resposta do aluno." };
    return { error: dbErrorMessage(error) };
  }
  refresh(studentId);
  return { success: "Questionário criado. Envie o link ao aluno pelo WhatsApp." };
}

/** Marca como usado (já virou ficha). */
export async function markQuestionnaireUsed(studentId: string, id: string, _prev: ActionState): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { error } = await supabase.from("student_questionnaires").update({ status: "usado" }).eq("id", id).eq("status", "respondido");
  if (error) return { error: dbErrorMessage(error) };
  refresh(studentId);
  return { success: "Marcado como usado." };
}

export async function deleteQuestionnaire(studentId: string, id: string, _prev: ActionState): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!uuid.safeParse(id).success) return { error: "Pedido inválido." };
  const { error } = await supabase.from("student_questionnaires").delete().eq("id", id);
  if (error) return { error: dbErrorMessage(error) };
  refresh(studentId);
  return { success: "Questionário removido." };
}
