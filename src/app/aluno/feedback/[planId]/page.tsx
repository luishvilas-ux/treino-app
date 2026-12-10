import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CalendarClock, CheckCircle2 } from "lucide-react";
import { requireStudent } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { FeedbackWizard } from "@/components/feedback/feedback-wizard";
import { AnswersView } from "@/components/feedback/answers-view";
import { feedbackAvailability, studentCanEdit } from "@/lib/feedback/core";
import { getFeedbackSettings, getPlanWithExercises, readAnswers } from "@/lib/feedback/data";
import { formatDate, todayBR } from "@/lib/utils";

export const metadata: Metadata = { title: "Avaliar meu treinamento" };

export default function StudentFeedbackPage({ params }: PageProps<"/aluno/feedback/[planId]">) {
  return (
    <div>
      <PageHeader backHref="/aluno" backLabel="Treinos" title="Avaliar meu treinamento" description="Leva menos de 2 minutos." />
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  const { profile, supabase } = await requireStudent();
  if (!profile.is_active) notFound();

  const loaded = await getPlanWithExercises(supabase, planId);
  if (!loaded || loaded.plan.student_id !== profile.id) notFound();
  const settings = await getFeedbackSettings(supabase, profile.trainer_id);
  if (!settings) notFound(); // módulo ainda não instalado no banco

  const { data: feedback } = await supabase
    .from("plan_feedbacks")
    .select("id, status, answers")
    .eq("plan_id", planId)
    .maybeSingle();

  const avail = feedbackAvailability({
    endDate: loaded.plan.end_date,
    today: todayBR(),
    leadDays: settings.feedback_lead_days,
    enabled: settings.feedback_enabled,
    status: feedback?.status,
  });

  if (!feedback && !avail.open) {
    return (
      <Card className="flex flex-col items-center p-8 text-center">
        <CalendarClock className="mb-3 size-8 text-zinc-300" />
        <p className="font-medium">Ainda não é hora de avaliar esta ficha</p>
        <p className="mt-1 max-w-xs text-sm text-zinc-500">
          {avail.opensOn
            ? `O formulário abre em ${formatDate(avail.opensOn)}, perto do fim do ciclo.`
            : "Seu professor vai liberar o formulário quando o ciclo estiver chegando ao fim."}
        </p>
        <Link href="/aluno" className={buttonVariants({ variant: "outline", className: "mt-5" })}>
          Voltar aos treinos
        </Link>
      </Card>
    );
  }

  const answers = readAnswers(feedback);

  if (feedback && !studentCanEdit(feedback.status)) {
    return (
      <div className="flex flex-col gap-4">
        <Card className="flex items-start gap-3 border-sky-200 bg-sky-50 p-4 text-sky-900">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm">
            Seu professor já recebeu e analisou este feedback, por isso ele não pode mais ser alterado. Obrigado!
          </p>
        </Card>
        <Card className="p-4">
          <p className="mb-3 text-sm font-medium text-zinc-500">{loaded.plan.name} · suas respostas</p>
          <AnswersView a={answers} compact />
        </Card>
      </div>
    );
  }

  const { exercise_names: _names, ...initial } = answers;
  void _names;
  return (
    <FeedbackWizard
      planId={planId}
      planName={loaded.plan.name}
      exercises={loaded.exercises}
      initial={initial}
      initialStatus={feedback?.status ?? null}
      required={settings.required_questions}
    />
  );
}
