"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, optionalDate, optionalNumber, optionalText } from "@/lib/validation/common";
import { ageOn, bodyFatFromSkinfolds } from "@/lib/body-fat";
import { todayBR } from "@/lib/utils";
import { NUMBER_FIELDS, PHOTO_BUCKET, PHOTO_FIELDS } from "./fields";

const numberShape = Object.fromEntries(
  NUMBER_FIELDS.map((f) => [f.name, optionalNumber({ min: f.min, max: f.max, label: f.label })]),
) as { [K in (typeof NUMBER_FIELDS)[number]["name"]]: ReturnType<typeof optionalNumber> };

const photoPath = z
  .string()
  .trim()
  .max(300)
  .optional()
  .transform((v) => (v ? v : null));

const schema = z.object({
  ...numberShape,
  measured_on: optionalDate,
  sex: z
    .enum(["M", "F", ""])
    .optional()
    .transform((v) => (v ? v : null)),
  notes: optionalText(1000, "Observações"),
  photo_front: photoPath,
  photo_side: photoPath,
  photo_back: photoPath,
});

const KEYS = [...NUMBER_FIELDS.map((f) => f.name), "measured_on", "sex", "notes", ...PHOTO_FIELDS.map((f) => f.name)];

/** Onde fica a lista de avaliações para quem está logado. */
function listPath(role: "trainer" | "student", studentId: string) {
  return role === "trainer" ? `/treinador/alunos/${studentId}/avaliacao` : "/aluno/avaliacao";
}

/**
 * Cria (assessmentId null) ou altera uma avaliação. Serve para o aluno (dele
 * mesmo) e para o treinador (dos alunos dele): o RLS garante isso no banco.
 */
export async function saveAssessment(
  studentId: string,
  assessmentId: string | null,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sua sessão expirou. Entre novamente." };
  if (profile.role === "student" && profile.id !== studentId) return { error: "Sem permissão." };

  const parsed = schema.safeParse(formToObject(formData, KEYS));
  if (!parsed.success) return zodToState(parsed.error);
  const data = { ...parsed.data, measured_on: parsed.data.measured_on ?? todayBR() };

  // Fotos só podem estar na pasta do próprio aluno.
  for (const f of PHOTO_FIELDS) {
    const path = data[f.name];
    if (path && !path.startsWith(`${studentId}/`)) return { error: "Foto inválida." };
  }

  const supabase = await createClient();
  const { data: student } = await supabase.from("profiles").select("birth_date").eq("id", studentId).maybeSingle();
  if (!student) return { error: "Aluno não encontrado." };

  // % de gordura: se não foi digitado, calcula pelas dobras cutâneas.
  let note: string | undefined;
  if (data.body_fat_pct === null) {
    const calc = bodyFatFromSkinfolds(data, data.sex, ageOn(student.birth_date, data.measured_on));
    if (calc) {
      data.body_fat_pct = calc.pct;
      note = ` % de gordura calculado (${calc.protocol}): ${calc.pct.toLocaleString("pt-BR")}%.`;
    }
  }

  const hasSomething = NUMBER_FIELDS.some((f) => data[f.name] !== null) || PHOTO_FIELDS.some((f) => data[f.name]) || data.notes;
  if (!hasSomething) return { error: "Preencha pelo menos uma medida ou envie uma foto." };

  if (assessmentId) {
    const { data: old } = await supabase
      .from("body_assessments")
      .select("photo_front, photo_side, photo_back")
      .eq("id", assessmentId)
      .maybeSingle();
    const { data: rows, error } = await supabase.from("body_assessments").update(data).eq("id", assessmentId).select("id");
    if (error) return { error: dbErrorMessage(error) };
    if (!rows?.length) return { error: "Avaliação não encontrada." };
    // Apaga do Storage as fotos que foram trocadas/removidas.
    const removed = PHOTO_FIELDS.map((f) => old?.[f.name]).filter((p): p is string => !!p && !PHOTO_FIELDS.some((f) => data[f.name] === p));
    if (removed.length) await supabase.storage.from(PHOTO_BUCKET).remove(removed);
  } else {
    const { error } = await supabase.from("body_assessments").insert({ ...data, student_id: studentId, created_by: profile.id });
    if (error) return { error: dbErrorMessage(error) };
  }

  const path = listPath(profile.role, studentId);
  revalidatePath(path);
  redirect(`${path}?salvo=1${note ? `&info=${encodeURIComponent(note.trim())}` : ""}`);
}

export async function deleteAssessment(assessmentId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sua sessão expirou. Entre novamente." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("body_assessments")
    .delete()
    .eq("id", assessmentId)
    .select("student_id, photo_front, photo_side, photo_back");
  if (error) return { error: dbErrorMessage(error) };
  if (!data?.length) return { error: "Avaliação não encontrada." };
  const photos = [data[0].photo_front, data[0].photo_side, data[0].photo_back].filter((p): p is string => !!p);
  if (photos.length) await supabase.storage.from(PHOTO_BUCKET).remove(photos);
  revalidatePath(listPath(profile.role, data[0].student_id));
  return { success: "Avaliação excluída." };
}
