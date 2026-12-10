"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { createAdminClient } from "@/lib/supabase/admin";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, optionalText, uuid } from "@/lib/validation/common";
import { QUESTION_KEYS } from "@/lib/feedback/core";
import { getFeedbackSettings } from "@/lib/feedback/data";
import { notify } from "@/lib/feedback/notify";

function revalidate() {
  revalidatePath("/treinador/feedbacks");
  revalidatePath("/treinador/alunos");
  revalidatePath("/treinador/fichas");
  revalidatePath("/aluno");
}

/**
 * Professor pede o feedback de uma ficha a qualquer momento (libera o formulário na hora).
 * Não bloqueia nada: o aluno continua treinando com a ficha atual.
 */
export async function requestFeedback(planId: string): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  if (!uuid.safeParse(planId).success) return { error: "Ficha inválida." };

  // RLS: só enxerga fichas dos próprios alunos.
  const { data: plan } = await supabase
    .from("workout_plans")
    .select("id, name, student_id, is_active")
    .eq("id", planId)
    .eq("is_template", false)
    .maybeSingle();
  if (!plan?.student_id) return { error: "Ficha não encontrada." };

  const { data: existing } = await supabase.from("plan_feedbacks").select("id, status").eq("plan_id", planId).maybeSingle();
  if (existing && ["draft", "submitted"].includes(existing.status)) {
    return { success: existing.status === "submitted" ? "O aluno já enviou este feedback." : "O aluno já começou a responder." };
  }
  if (existing && ["analyzed", "used"].includes(existing.status)) return { error: "Este feedback já foi analisado." };

  const now = new Date().toISOString();
  let feedbackId = existing?.id;
  if (existing) {
    // "requested" (pedir de novo) ou "closed" (reabrir)
    const { error } = await supabase
      .from("plan_feedbacks")
      .update({ status: "requested", requested_at: now, requested_by: profile.id })
      .eq("id", existing.id);
    if (error) return { error: dbErrorMessage(error) };
  } else {
    const { data, error } = await supabase
      .from("plan_feedbacks")
      .insert({ student_id: plan.student_id, plan_id: planId, status: "requested", requested_at: now, requested_by: profile.id })
      .select("id")
      .single();
    if (error) return { error: dbErrorMessage(error) };
    feedbackId = data.id;
  }

  const settings = await getFeedbackSettings(supabase, profile.id);
  if (feedbackId && plan.is_active && settings?.notifications_enabled) {
    await notify(createAdminClient(), {
      userId: plan.student_id,
      kind: "feedback_request",
      title: "Seu professor pediu sua avaliação do treino",
      body: `Conte como foi a ficha “${plan.name}”. Leva menos de 2 minutos.`,
      url: `/aluno/feedback/${planId}`,
      dedupeKey: `feedback_request:${feedbackId}:${now.slice(0, 10)}`,
      push: { title: "Avalie seu treino", body: "Seu professor quer saber como foi o ciclo. Leva menos de 2 minutos." },
    });
  }
  revalidate();
  return { success: "Feedback solicitado! O aluno já pode responder." };
}

/** Encerra o ciclo sem feedback (fica cinza na central). Não apaga nada. */
export async function closeCycle(planId: string): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!uuid.safeParse(planId).success) return { error: "Ficha inválida." };
  const { data: plan } = await supabase.from("workout_plans").select("id, student_id").eq("id", planId).maybeSingle();
  if (!plan?.student_id) return { error: "Ficha não encontrada." };
  const { data: existing } = await supabase.from("plan_feedbacks").select("id, status").eq("plan_id", planId).maybeSingle();
  if (existing && !["requested", "draft"].includes(existing.status)) {
    return { error: "O aluno já enviou o feedback: analise-o em vez de encerrar." };
  }
  const { error } = existing
    ? await supabase.from("plan_feedbacks").update({ status: "closed" }).eq("id", existing.id)
    : await supabase.from("plan_feedbacks").insert({ student_id: plan.student_id, plan_id: planId, status: "closed" });
  if (error) return { error: dbErrorMessage(error) };
  revalidate();
  return { success: "Ciclo encerrado sem feedback." };
}

const reviewSchema = z.object({
  technical_notes: optionalText(3000, "Observações técnicas"),
  cycle_analysis: optionalText(3000, "Análise do ciclo"),
  recommendations: optionalText(3000, "Recomendações"),
  status: z.enum(["pending", "in_progress", "done"], { message: "Escolha o status da análise." }),
});

/** Análise interna do professor (nunca aparece para o aluno). */
export async function saveReview(feedbackId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  if (!uuid.safeParse(feedbackId).success) return { error: "Feedback inválido." };
  const parsed = reviewSchema.safeParse(formToObject(formData, ["technical_notes", "cycle_analysis", "recommendations", "status"]));
  if (!parsed.success) return zodToState(parsed.error);

  const { data: fb } = await supabase.from("plan_feedbacks").select("id, status").eq("id", feedbackId).maybeSingle();
  if (!fb) return { error: "Feedback não encontrado." };

  const { data: prevReview } = await supabase.from("feedback_reviews").select("analyzed_at").eq("feedback_id", feedbackId).maybeSingle();
  const done = parsed.data.status === "done";
  const { error } = await supabase.from("feedback_reviews").upsert(
    {
      feedback_id: feedbackId,
      ...parsed.data,
      analyzed_at: done ? (prevReview?.analyzed_at ?? new Date().toISOString()) : null,
      analyzed_by: profile.id,
    },
    { onConflict: "feedback_id" },
  );
  if (error) return { error: dbErrorMessage(error) };

  // Concluir a análise trava a edição pelo aluno; reabrir a análise devolve a edição.
  if (done && fb.status === "submitted") {
    await supabase.from("plan_feedbacks").update({ status: "analyzed" }).eq("id", feedbackId);
  } else if (!done && fb.status === "analyzed") {
    await supabase.from("plan_feedbacks").update({ status: "submitted" }).eq("id", feedbackId);
  }
  revalidate();
  revalidatePath(`/treinador/feedbacks/${feedbackId}`);
  return { success: done ? "Análise concluída." : "Análise salva." };
}

/**
 * Concluir renovação: liga o feedback à nova ficha (next_plan_id), marca como usado
 * e registra a ficha anterior na nova (previous_plan_id). Só com o clique do professor.
 */
export async function completeRenewal(feedbackId: string, newPlanId: string): Promise<ActionState> {
  const { supabase } = await requireTrainer();
  if (!uuid.safeParse(feedbackId).success || !uuid.safeParse(newPlanId).success) return { error: "Dados inválidos." };

  const [{ data: fb }, { data: plan }] = await Promise.all([
    supabase.from("plan_feedbacks").select("id, student_id, plan_id, status").eq("id", feedbackId).maybeSingle(),
    supabase.from("workout_plans").select("id, student_id").eq("id", newPlanId).maybeSingle(),
  ]);
  if (!fb || !plan) return { error: "Não encontrado." };
  if (plan.student_id !== fb.student_id) return { error: "A nova ficha precisa ser do mesmo aluno." };
  if (fb.plan_id === newPlanId) return { error: "Escolha a nova ficha (não a do próprio ciclo avaliado)." };
  if (!["submitted", "analyzed", "used"].includes(fb.status)) return { error: "O aluno ainda não enviou este feedback." };

  const { error } = await supabase
    .from("plan_feedbacks")
    .update({ next_plan_id: newPlanId, status: "used", used_at: new Date().toISOString() })
    .eq("id", feedbackId);
  if (error) return { error: dbErrorMessage(error) };
  if (fb.plan_id) await supabase.from("workout_plans").update({ previous_plan_id: fb.plan_id }).eq("id", newPlanId);

  revalidate();
  revalidatePath(`/treinador/fichas/${newPlanId}`);
  return { success: "Renovação concluída: o feedback foi vinculado à nova ficha." };
}

const settingsSchema = z.object({
  feedback_enabled: z.boolean(),
  notifications_enabled: z.boolean(),
  feedback_lead_days: z.coerce.number().int().min(0, "Mínimo 0.").max(60, "Máximo 60 dias."),
  reminder_days: z.array(z.coerce.number().int().min(1).max(30)).max(10),
  required_questions: z.array(z.enum(QUESTION_KEYS as [string, ...string[]])).max(QUESTION_KEYS.length),
});

export async function saveFeedbackSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  const parsed = settingsSchema.safeParse({
    feedback_enabled: formData.get("feedback_enabled") === "on",
    notifications_enabled: formData.get("notifications_enabled") === "on",
    feedback_lead_days: formData.get("feedback_lead_days") ?? "7",
    reminder_days: formData.getAll("reminder_days"),
    required_questions: formData.getAll("required_questions"),
  });
  if (!parsed.success) return zodToState(parsed.error);
  const reminder_days = [...new Set(parsed.data.reminder_days)].filter((d) => d < parsed.data.feedback_lead_days).sort((a, b) => b - a);

  const { error } = await supabase
    .from("trainer_settings")
    .upsert({ trainer_id: profile.id, ...parsed.data, reminder_days, updated_at: new Date().toISOString() }, { onConflict: "trainer_id" });
  if (error) return { error: dbErrorMessage(error) };
  revalidate();
  return { success: "Configurações salvas." };
}

/** Versão de formulário: a nova ficha vem do <select name="new_plan_id">. */
export async function completeRenewalForm(feedbackId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const newPlanId = String(formData.get("new_plan_id") ?? "");
  if (!newPlanId) return { error: "Escolha a nova ficha." };
  return completeRenewal(feedbackId, newPlanId);
}
