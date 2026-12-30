"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { createAdminClient } from "@/lib/supabase/admin";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, optionalDate, optionalText, uuid } from "@/lib/validation/common";

const FIELDS = ["full_name", "email", "password", "phone", "birth_date", "goal", "notes"] as const;

const baseSchema = z.object({
  full_name: z.string().trim().min(2, "Informe o nome completo.").max(120, "Nome muito longo."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  phone: optionalText(30, "Telefone"),
  birth_date: optionalDate,
  goal: optionalText(200, "Objetivo"),
  notes: optionalText(2000, "Observações"),
});

const createSchema = baseSchema.extend({
  password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres.").max(72),
});

const updateSchema = baseSchema.extend({
  password: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || (v.length >= 8 && v.length <= 72), "A senha precisa ter pelo menos 8 caracteres."),
});

function revalidateStudents() {
  revalidatePath("/treinador", "layout");
}

/** Confirma (via RLS) que o aluno pertence ao treinador logado. */
async function getOwnStudent(studentId: string) {
  const ctx = await requireTrainer();
  if (!uuid.safeParse(studentId).success) return { ...ctx, student: null };
  const { data: student } = await ctx.supabase
    .from("profiles")
    .select("id, email, full_name, is_active")
    .eq("id", studentId)
    .eq("role", "student")
    .maybeSingle();
  return { ...ctx, student };
}

export async function createStudent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile: trainer } = await requireTrainer();
  const parsed = createSchema.safeParse(formToObject(formData, FIELDS));
  if (!parsed.success) return zodToState(parsed.error);
  const { email, password, full_name, ...details } = parsed.data;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "student", trainer_id: trainer.id },
    user_metadata: { full_name },
  });

  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.status === 422) {
      return { error: "Confira os campos destacados.", fieldErrors: { email: "Já existe uma conta com este e-mail." } };
    }
    return { error: `Não foi possível criar o acesso do aluno: ${error?.message ?? "erro desconhecido"}` };
  }

  // Grava vínculo e dados do aluno com a service_role (independe do metadata
  // lido pelo trigger). Se falhar, desfaz a criação da conta.
  const { error: profileError } = await admin
    .from("profiles")
    .update({ role: "student", trainer_id: trainer.id, full_name, ...details })
    .eq("id", data.user.id);

  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: dbErrorMessage(profileError) };
  }

  // Anamnese pendente para o aluno responder ao entrar (se o módulo ainda não está no banco, ignora).
  await admin.from("student_questionnaires").insert({ student_id: data.user.id, trainer_id: trainer.id, kind: "anamnese" });

  revalidateStudents();
  redirect(`/treinador/alunos/${data.user.id}?criado=1`);
}

export async function updateStudent(studentId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, student } = await getOwnStudent(studentId);
  if (!student) return { error: "Aluno não encontrado." };

  const parsed = updateSchema.safeParse(formToObject(formData, FIELDS));
  if (!parsed.success) return zodToState(parsed.error);
  const { email, password, ...fields } = parsed.data;

  const { error } = await supabase.from("profiles").update(fields).eq("id", studentId);
  if (error) return { error: dbErrorMessage(error) };

  // E-mail e senha ficam no Supabase Auth: exigem a service_role.
  if (email !== student.email || password) {
    const admin = createAdminClient();
    const { error: authError } = await admin.auth.admin.updateUserById(studentId, {
      ...(email !== student.email ? { email, email_confirm: true } : {}),
      ...(password ? { password } : {}),
    });
    if (authError) {
      if (authError.code === "email_exists" || authError.status === 422) {
        return { error: "Confira os campos destacados.", fieldErrors: { email: "Já existe uma conta com este e-mail." } };
      }
      return { error: `Dados salvos, mas não foi possível atualizar o acesso: ${authError.message}` };
    }
  }

  revalidateStudents();
  return { success: password ? "Dados e senha atualizados." : "Dados atualizados." };
}

export async function setStudentActive(studentId: string, active: boolean): Promise<ActionState> {
  const { supabase, student } = await getOwnStudent(studentId);
  if (!student) return { error: "Aluno não encontrado." };

  const { error } = await supabase.from("profiles").update({ is_active: active }).eq("id", studentId);
  if (error) return { error: dbErrorMessage(error) };

  revalidateStudents();
  return { success: active ? "Aluno reativado." : "Aluno desativado. Ele não verá mais as fichas." };
}

export async function deleteStudent(studentId: string): Promise<ActionState> {
  const { student } = await getOwnStudent(studentId);
  if (!student) return { error: "Aluno não encontrado." };

  // Remove a conta no Auth; o banco apaga perfil, fichas e histórico em cascata.
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(studentId);
  if (error) return { error: `Não foi possível excluir: ${error.message}` };

  revalidateStudents();
  redirect("/treinador/alunos?excluido=1");
}
