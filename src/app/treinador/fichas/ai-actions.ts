"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireTrainer } from "@/lib/dal";
import { zodToState, type ActionState } from "@/lib/action-state";
import { formToObject, optionalText, requiredNumber, uuid } from "@/lib/validation/common";
import { AiPlanError, generatePlan, isAiConfigured } from "@/lib/ai/plan-generator";
import { savePlanDraft } from "@/lib/ai/save-plan";

const LEVELS = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" } as const;
const EQUIPMENT = {
  academia: "Academia completa (máquinas, polias, barras e halteres)",
  basica: "Academia básica (halteres, barras, banco e algumas máquinas)",
  casa: "Em casa (halteres, elásticos e peso do corpo)",
} as const;

const schema = z.object({
  student_id: uuid.or(z.literal("")).refine((v) => v !== "", "Escolha o aluno."),
  sessions: requiredNumber({ min: 1, max: 6, int: true, label: "Sessões" }),
  level: z.enum(Object.keys(LEVELS) as [keyof typeof LEVELS], { error: "Escolha o nível." }),
  minutes: requiredNumber({ min: 20, max: 150, int: true, label: "Duração" }),
  equipment: z.enum(Object.keys(EQUIPMENT) as [keyof typeof EQUIPMENT], { error: "Escolha os equipamentos." }),
  focus: optionalText(200, "Foco"),
  instructions: optionalText(1500, "Instruções"),
});

function ageFrom(birth: string | null) {
  if (!birth) return null;
  const b = new Date(`${birth}T12:00:00`);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) age--;
  return age > 0 && age < 120 ? age : null;
}

export async function generatePlanWithAI(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, supabase } = await requireTrainer();
  if (!isAiConfigured()) {
    return { error: "A IA ainda não foi configurada (falta a ANTHROPIC_API_KEY na Vercel)." };
  }

  const parsed = schema.safeParse(
    formToObject(formData, ["student_id", "sessions", "level", "minutes", "equipment", "focus", "instructions"]),
  );
  if (!parsed.success) return zodToState(parsed.error);
  const input = parsed.data;
  const allowNew = formData.get("allow_new") === "on";

  const [{ data: student }, { data: library }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, goal, notes, birth_date").eq("id", input.student_id).maybeSingle(),
    supabase.from("exercises").select("id, name, muscle_group").eq("is_archived", false).order("name"),
  ]);
  if (!student) return { error: "Aluno não encontrado." };
  if (!allowNew && !library?.length) {
    return { error: "Sua biblioteca está vazia. Cadastre exercícios ou permita que a IA crie novos." };
  }

  const refs = (library ?? []).map((e, i) => ({ ref: `E${i + 1}`, ...e }));

  let plan;
  try {
    plan = await generatePlan({
      sessions: input.sessions,
      level: LEVELS[input.level],
      minutes: input.minutes,
      equipment: EQUIPMENT[input.equipment],
      focus: input.focus,
      instructions: input.instructions,
      allowNewExercises: allowNew,
      student: { goal: student.goal, notes: student.notes, age: ageFrom(student.birth_date) },
      library: refs.map(({ ref, name, muscle_group }) => ({ ref, name, muscle_group })),
    });
  } catch (error) {
    if (error instanceof AiPlanError) return { error: error.message };
    console.error("[ia] erro inesperado:", error);
    return { error: "Não foi possível gerar a ficha agora. Tente de novo." };
  }

  const saved = await savePlanDraft({
    supabase,
    trainerId: profile.id,
    studentId: student.id,
    plan,
    library: library ?? [],
    allowNew,
    maxSessions: input.sessions,
    fallbackName: "Ficha gerada por IA",
  });
  if ("error" in saved) return { error: saved.error };

  revalidatePath("/treinador", "layout");
  redirect(`/treinador/fichas/${saved.planId}?ia=1`);
}
