import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { PrintablePlan } from "@/components/plan/plan-print";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Ficha completa para imprimir/compartilhar. O RLS decide quem pode ver. */
export async function getPrintablePlan(supabase: Supabase, planId: string): Promise<PrintablePlan | null> {
  const { data } = await supabase
    .from("workout_plans")
    .select(
      `name, description, start_date, end_date,
       student:profiles!workout_plans_student_id_fkey(full_name, phone),
       sessions:workout_sessions(id, name, description, position,
         exercises:session_exercises(*, exercise:exercises(name)))`,
    )
    .eq("id", planId)
    .maybeSingle();
  if (!data) return null;
  return {
    name: data.name,
    description: data.description,
    start_date: data.start_date,
    end_date: data.end_date,
    studentName: data.student?.full_name ?? "",
    studentPhone: data.student?.phone ?? null,
    sessions: [...data.sessions]
      .sort((a, b) => a.position - b.position)
      .map((s) => ({ ...s, exercises: [...s.exercises].sort((a, b) => a.position - b.position) })),
  };
}
