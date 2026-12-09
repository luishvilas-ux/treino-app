import "server-only";
import { notFound } from "next/navigation";
import type { createClient } from "@/lib/supabase/server";
import { FormMessage } from "@/components/ui/form-message";
import { todayBR } from "@/lib/utils";
import { AssessmentForm } from "./assessment-form";
import { AssessmentView, getAssessments } from "./assessment-view";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Conteúdo da página "Avaliação física" (aluno ou treinador). */
export async function AssessmentListContent({
  supabase,
  studentId,
  basePath,
  saved,
  info,
}: {
  supabase: Supabase;
  studentId: string;
  basePath: string;
  saved?: boolean;
  info?: string;
}) {
  const list = await getAssessments(supabase, studentId);
  return (
    <div className="flex flex-col gap-4">
      {saved && <FormMessage state={{ success: `Avaliação salva!${info ? ` ${info}` : ""}` }} />}
      <AssessmentView list={list} newHref={`${basePath}/nova`} editHref={(id) => `${basePath}/${id}`} />
    </div>
  );
}

/** Formulário de nova avaliação (assessmentId ausente) ou edição. */
export async function AssessmentFormContent({
  supabase,
  studentId,
  assessmentId,
  isTrainer,
}: {
  supabase: Supabase;
  studentId: string;
  assessmentId?: string;
  isTrainer: boolean;
}) {
  const [{ data: student }, list] = await Promise.all([
    supabase.from("profiles").select("birth_date").eq("id", studentId).maybeSingle(),
    getAssessments(supabase, studentId),
  ]);
  if (!student) notFound();
  const assessment = assessmentId ? list.find((a) => a.id === assessmentId) : null;
  if (assessmentId && !assessment) notFound();
  // Sexo e altura: aproveita da última avaliação.
  const lastSex = list.find((a) => a.sex)?.sex ?? null;
  const lastHeight = list.find((a) => a.height_cm)?.height_cm ?? null;

  return (
    <AssessmentForm
      studentId={studentId}
      assessment={assessment ?? null}
      defaultHeight={lastHeight}
      defaultDate={todayBR()}
      photoUrls={assessment?.photos}
      defaultSex={lastSex}
      hasBirthDate={!!student.birth_date}
      isTrainer={isTrainer}
    />
  );
}
