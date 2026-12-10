"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { uuid } from "@/lib/validation/common";
import {
  answersSchema,
  feedbackAvailability,
  missingRequired,
  normalizeAnswers,
  QUESTIONS,
  studentCanEdit,
  summaryColumns,
  type StoredAnswers,
} from "@/lib/feedback/core";
import { getFeedbackSettings, getPlanWithExercises } from "@/lib/feedback/data";
import { notify } from "@/lib/feedback/notify";
import { todayBR } from "@/lib/utils";

export type SaveFeedbackResult = { ok: true; status: string } | { ok: false; error: string; missing?: string[] };

/**
 * Salva o feedback do aluno logado para uma ficha.
 * mode "draft": rascunho (salvo a cada troca de etapa) · "submit": envio final.
 * Toda validação é refeita aqui; o RLS e o gatilho no banco são a segunda barreira.
 */
export async function saveFeedback(planId: string, raw: unknown, mode: "draft" | "submit"): Promise<SaveFeedbackResult> {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "student") return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  if (!profile.is_active) return { ok: false, error: "Seu acesso está desativado. Fale com seu treinador." };
  if (!uuid.safeParse(planId).success) return { ok: false, error: "Ficha inválida." };

  const parsed = answersSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Algumas respostas estão em formato inválido. Confira e tente de novo." };
  const answers = normalizeAnswers(parsed.data);

  const supabase = await createClient();
  const loaded = await getPlanWithExercises(supabase, planId);
  if (!loaded || loaded.plan.student_id !== profile.id) return { ok: false, error: "Ficha não encontrada." };

  // Só aceita exercícios que estão nesta ficha; guarda os nomes para o histórico.
  const names = new Map(loaded.exercises.map((e) => [e.id, e.name]));
  const onlyPlan = (list: string[]) => [...new Set(list)].filter((id) => names.has(id));
  answers.pain_exercise_ids = onlyPlan(answers.pain_exercise_ids);
  answers.keep_exercise_ids = onlyPlan(answers.keep_exercise_ids);
  answers.replace_exercise_ids = onlyPlan(answers.replace_exercise_ids);
  answers.liked_exercise_ids = onlyPlan(answers.liked_exercise_ids);
  answers.hard_exercise_ids = onlyPlan(answers.hard_exercise_ids);
  const used = new Set([
    ...answers.pain_exercise_ids,
    ...answers.keep_exercise_ids,
    ...answers.replace_exercise_ids,
    ...answers.liked_exercise_ids,
    ...answers.hard_exercise_ids,
  ]);
  const stored: StoredAnswers = { ...answers, exercise_names: Object.fromEntries([...used].map((id) => [id, names.get(id)!])) };

  const settings = await getFeedbackSettings(supabase, profile.trainer_id);
  if (!settings) return { ok: false, error: "O feedback ainda não está disponível." };

  const { data: existing } = await supabase
    .from("plan_feedbacks")
    .select("id, status")
    .eq("plan_id", planId)
    .maybeSingle();

  const avail = feedbackAvailability({
    endDate: loaded.plan.end_date,
    today: todayBR(),
    leadDays: settings.feedback_lead_days,
    enabled: settings.feedback_enabled,
    status: existing?.status,
  });
  if (!existing && !avail.open) return { ok: false, error: "O feedback desta ficha ainda não está liberado." };
  if (existing && !studentCanEdit(existing.status)) {
    return { ok: false, error: "Seu professor já analisou este feedback, então ele não pode mais ser alterado." };
  }

  if (mode === "submit") {
    const missing = missingRequired(answers, settings.required_questions);
    if (missing.length) {
      const labels = QUESTIONS.filter((q) => missing.includes(q.key)).map((q) => q.label);
      return { ok: false, error: `Responda: ${labels.join(", ")}.`, missing };
    }
  }

  // Depois de enviado, salvar de novo mantém "enviado" (não volta a rascunho).
  const status = mode === "submit" || existing?.status === "submitted" ? "submitted" : "draft";
  const row = { ...summaryColumns(answers), answers: stored, status } as const;

  let feedbackId = existing?.id;
  let wasSubmitted = existing?.status === "submitted";
  if (existing) {
    const { error } = await supabase.from("plan_feedbacks").update(row).eq("id", existing.id);
    if (error) return { ok: false, error: "Não foi possível salvar agora. Tente novamente." };
  } else {
    const { data, error } = await supabase
      .from("plan_feedbacks")
      .insert({ ...row, student_id: profile.id, plan_id: planId })
      .select("id")
      .single();
    if (error?.code === "23505") {
      // Outro aparelho criou ao mesmo tempo: atualiza o que existe (sem duplicar).
      const { data: again } = await supabase.from("plan_feedbacks").select("id, status").eq("plan_id", planId).single();
      if (!again || !studentCanEdit(again.status)) return { ok: false, error: "Este feedback já foi enviado." };
      wasSubmitted = again.status === "submitted";
      const { error: e2 } = await supabase.from("plan_feedbacks").update(row).eq("id", again.id);
      if (e2) return { ok: false, error: "Não foi possível salvar agora. Tente novamente." };
      feedbackId = again.id;
    } else if (error || !data) {
      return { ok: false, error: "Não foi possível salvar agora. Tente novamente." };
    } else {
      feedbackId = data.id;
    }
  }

  // Avisa o professor no envio (1x por feedback; edição posterior: 1 aviso por dia).
  if (mode === "submit" && feedbackId && profile.trainer_id && settings.notifications_enabled) {
    const first = !wasSubmitted;
    const admin = createAdminClient();
    await notify(admin, {
      userId: profile.trainer_id,
      kind: first ? "feedback_submitted" : "feedback_updated",
      title: first ? `Feedback recebido: ${profile.full_name}` : `Feedback atualizado: ${profile.full_name}`,
      body: `Ficha “${loaded.plan.name}”.${answers.has_pain ? " Há relato de desconforto — confira." : ""}`,
      url: `/treinador/feedbacks/${feedbackId}`,
      dedupeKey: first ? `feedback_submitted:${feedbackId}` : `feedback_updated:${feedbackId}:${todayBR()}`,
      push: { title: "Novo feedback de aluno", body: "Um aluno respondeu o feedback do treino. Abra o app para ver." },
    });
  }

  revalidatePath("/aluno");
  return { ok: true, status };
}
