"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, uuid } from "@/lib/validation/common";
import { savePlanDraft } from "@/lib/ai/save-plan";
import { ImportedPlan, extractJson, toMuscleGroup } from "@/lib/ai/import-plan";

const schema = z.object({
  student_id: uuid.or(z.literal("")).refine((v) => v !== "", "Escolha o aluno."),
  plan_json: z.string().trim().min(2, "Cole a ficha gerada no Claude."),
  questionnaire_id: z.string().optional(),
});

/** Importa uma ficha gerada no Claude (JSON colado) como rascunho inativo para revisão. */
export async function importPlanFromClaude(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();

  const parsed = schema.safeParse(formToObject(formData, ["student_id", "plan_json", "questionnaire_id"]));
  if (!parsed.success) return zodToState(parsed.error);
  const { student_id, plan_json, questionnaire_id } = parsed.data;
  const allowNew = formData.get("allow_new") === "on";

  let raw: ImportedPlan;
  try {
    const result = ImportedPlan.safeParse(extractJson(plan_json));
    if (!result.success) {
      const issue = result.error.issues[0];
      const where = issue.path.length ? ` (em ${issue.path.join(" › ")})` : "";
      return { error: `A ficha colada tem um problema: ${issue.message}${where}. Peça ao Claude para corrigir e colar de novo.` };
    }
    raw = result.data;
  } catch {
    return { error: "Não consegui ler o texto colado. Cole exatamente o JSON que o Claude gerou (começa com { e termina com })." };
  }

  const [{ data: student }, { data: library }] = await Promise.all([
    supabase.from("profiles").select("id").eq("id", student_id).maybeSingle(),
    supabase.from("exercises").select("id, name, muscle_group").eq("is_archived", false).order("name"),
  ]);
  if (!student) return { error: "Aluno não encontrado." };

  const saved = await savePlanDraft({
    supabase,
    trainerId: profile.id,
    studentId: student.id,
    plan: {
      plan_name: raw.plan_name,
      description: raw.description,
      sessions: raw.sessions.map((s) => ({
        name: s.name,
        description: s.description,
        exercises: s.exercises.map((e) => ({
          library_ref: null,
          new_exercise_name: e.name,
          new_exercise_muscle_group: toMuscleGroup(e.muscle_group),
          sets: e.sets,
          reps_min: e.reps_min,
          reps_max: e.reps_max ?? null,
          rest_seconds: e.rest_seconds,
          technique: e.technique ?? null,
          notes: e.notes ?? null,
        })),
      })),
    },
    library: library ?? [],
    allowNew,
    maxSessions: raw.sessions.length,
    fallbackName: "Ficha importada do Claude",
  });
  if ("error" in saved) return { error: saved.error };

  // Se a ficha partiu de um questionário, marca como usado e guarda qual ficha saiu dele.
  if (questionnaire_id && uuid.safeParse(questionnaire_id).success) {
    await supabase
      .from("student_questionnaires")
      .update({ status: "usado", plan_id: saved.planId })
      .eq("id", questionnaire_id)
      .eq("student_id", student.id)
      .in("status", ["respondido", "usado"]);
  }

  revalidatePath("/treinador", "layout");
  const missing = saved.skipped.length ? `&faltou=${saved.skipped.length}` : "";
  redirect(`/treinador/fichas/${saved.planId}?ia=claude${missing}`);
}

/** Guarda o link da conversa/Projeto do Claude do treinador (só endereços claude.ai). */
export async function saveClaudeUrl(url: string): Promise<{ ok: boolean; error?: string }> {
  const { profile, supabase } = await requireTrainer();
  const value = url.trim();
  if (value && (!/^https:\/\/claude\.ai\//.test(value) || value.length > 300)) {
    return { ok: false, error: "O link precisa começar com https://claude.ai/" };
  }
  const { error } = await supabase
    .from("trainer_settings")
    .upsert({ trainer_id: profile.id, claude_url: value || null }, { onConflict: "trainer_id" });
  if (error) return { ok: false, error: "Não foi possível salvar o link agora." };
  return { ok: true };
}
