import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CheckCircle2, ClipboardList, Copy, History, Lightbulb, Plus, User } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { AnswersView } from "@/components/feedback/answers-view";
import { ReviewForm } from "@/components/feedback/review-form";
import { RenewalForm } from "@/components/feedback/renewal-form";
import { SuggestionList } from "@/components/feedback/suggestion-list";
import { buildSuggestions, colorStatus, COLOR_STATUS } from "@/lib/feedback/core";
import { readAnswers } from "@/lib/feedback/data";
import { formatDate, formatDateTime } from "@/lib/utils";
import { completeRenewalForm, saveReview } from "../actions";

export const metadata: Metadata = { title: "Feedback do aluno" };

export default function FeedbackDetailPage({ params }: PageProps<"/treinador/feedbacks/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, supabase } = await requireTrainer();

  const { data: fb } = await supabase.from("plan_feedbacks").select("*").eq("id", id).maybeSingle();
  if (!fb) notFound();

  const [{ data: student }, { data: review }, { data: plan }, { data: otherPlans }] = await Promise.all([
    supabase.from("profiles").select("id, full_name").eq("id", fb.student_id).maybeSingle(),
    supabase.from("feedback_reviews").select("*").eq("feedback_id", id).maybeSingle(),
    fb.plan_id
      ? supabase.from("workout_plans").select("id, name, created_at, sessions:workout_sessions(id)").eq("id", fb.plan_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("workout_plans")
      .select("id, name, created_at")
      .eq("student_id", fb.student_id)
      .eq("is_template", false)
      .order("created_at", { ascending: false }),
  ]);
  const nextPlan = fb.next_plan_id ? (otherPlans ?? []).find((p) => p.id === fb.next_plan_id) : null;
  // Só fichas criadas depois da ficha avaliada podem ser "o próximo ciclo".
  const after = plan?.created_at ?? fb.created_at;
  const candidates = (otherPlans ?? []).filter((p) => p.id !== fb.plan_id && p.created_at > after);

  const a = readAnswers(fb);
  const color = colorStatus(fb);
  const cs = COLOR_STATUS[color];
  const answered = ["submitted", "analyzed", "used"].includes(fb.status);
  const suggestions = answered ? buildSuggestions(a, { currentSessions: plan?.sessions.length ?? null }) : [];

  return (
    <>
      <PageHeader
        backHref="/treinador/feedbacks"
        backLabel="Feedbacks e Renovações"
        title={
          <span className="flex flex-wrap items-center gap-2">
            {student?.full_name ?? "Aluno"} <Badge tone={cs.tone}>{cs.label}</Badge>
          </span>
        }
        description={
          <span className="flex flex-wrap gap-x-3">
            <span>
              Ficha: {plan ? <Link href={`/treinador/fichas/${plan.id}`} className="underline">{plan.name}</Link> : fb.plan_name || "removida"}
            </span>
            {fb.plan_end_date && <span>Término: {formatDate(fb.plan_end_date)}</span>}
            {fb.submitted_at && <span>Enviado {formatDateTime(fb.submitted_at)}</span>}
          </span>
        }
        actions={
          <>
            <Link href={`/treinador/alunos/${fb.student_id}`} className={buttonVariants({ variant: "outline" })}>
              <User /> Aluno
            </Link>
            <Link href={`/treinador/alunos/${fb.student_id}/feedback`} className={buttonVariants({ variant: "outline" })}>
              <History /> Histórico
            </Link>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Respostas do aluno</CardTitle>
              <Badge>Autodeclarado</Badge>
            </CardHeader>
            <CardContent>
              {answered ? (
                <AnswersView a={a} />
              ) : (
                <p className="text-sm text-zinc-500">
                  {fb.status === "draft" ? "O aluno começou a responder, mas ainda não enviou." : "O aluno ainda não respondeu."}
                </p>
              )}
            </CardContent>
          </Card>

          {suggestions.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lightbulb className="size-4 text-amber-500" /> Pontos para o próximo ciclo
                </CardTitle>
              </CardHeader>
              <CardContent>
                <SuggestionList items={suggestions} />
              </CardContent>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Análise do professor</CardTitle>
            </CardHeader>
            <CardContent>
              <ReviewForm
                action={saveReview.bind(null, id)}
                review={review}
                analyzedAt={review?.analyzed_at ? formatDateTime(review.analyzed_at) : null}
                analyzedBy={review?.analyzed_by ? (review.analyzed_by === profile.id ? profile.full_name : "Outro profissional") : null}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Renovação</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              {nextPlan ? (
                <p className="flex items-start gap-2 text-brand-800">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  <span>
                    Renovação concluída{fb.used_at ? ` em ${formatDate(fb.used_at.slice(0, 10))}` : ""}:{" "}
                    <Link href={`/treinador/fichas/${nextPlan.id}`} className="font-medium underline">
                      {nextPlan.name}
                    </Link>
                  </span>
                </p>
              ) : (
                <>
                  <p className="text-zinc-600">
                    Monte a próxima ficha: as orientações deste feedback aparecem na tela de montagem.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/treinador/fichas/nova?aluno=${fb.student_id}`} className={buttonVariants({ size: "sm" })}>
                      <Plus /> Nova ficha
                    </Link>
                    {plan && (
                      <Link href={`/treinador/fichas/${plan.id}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                        <Copy /> Duplicar a atual
                      </Link>
                    )}
                  </div>
                  {answered && <RenewalForm action={completeRenewalForm.bind(null, id)} plans={candidates} />}
                </>
              )}
              {!plan && !nextPlan && (
                <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                  <ClipboardList className="size-3.5" /> A ficha deste ciclo foi removida; o feedback continua no histórico.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
