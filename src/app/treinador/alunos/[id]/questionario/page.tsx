import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AlertTriangle, ClipboardList, ClipboardPaste, RotateCcw, Trash2 } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { KIND_LABEL, QUESTIONS, formatAnswer, healthAlerts, type Answers } from "@/lib/questionnaire/core";
import { formatDateTime } from "@/lib/utils";
import { deleteQuestionnaire, markQuestionnaireUsed, sendQuestionnaire } from "./actions";
import { ShareQuestionnaire } from "./share-button";

export const metadata: Metadata = { title: "Questionários do aluno" };

export default function StudentQuestionnairesPage({ params }: PageProps<"/treinador/alunos/[id]/questionario">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Content params={params} />
    </Suspense>
  );
}

const STATUS = {
  pendente: { label: "Aguardando o aluno", tone: "warning" },
  respondido: { label: "Respondido", tone: "success" },
  usado: { label: "Já usado numa ficha", tone: "neutral" },
} as const;

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireTrainer();

  const { data: student } = await supabase.from("profiles").select("id, full_name, phone").eq("id", id).eq("role", "student").maybeSingle();
  if (!student) notFound();

  const { data: rows, error } = await supabase
    .from("student_questionnaires")
    .select("id, kind, status, answers, requested_at, answered_at, plan_id")
    .eq("student_id", id)
    .order("requested_at", { ascending: false });

  const notInstalled = !!error && ["PGRST205", "42P01"].includes(error.code ?? "");

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={`Questionários · ${student.full_name}`}
        description="Envie ao aluno, ele responde pelo app, e você usa as respostas para gerar a ficha."
        backHref={`/treinador/alunos/${id}`}
        backLabel="Aluno"
      />

      {notInstalled ? (
        <Card>
          <CardContent className="text-sm">
            <p className="font-semibold">Falta instalar o módulo no banco</p>
            <p className="mt-1 text-zinc-600">
              No Supabase, abra <b>SQL Editor</b>, cole o conteúdo de <code>supabase/migrations/010_questionarios.sql</code> e clique em Run. Depois
              recarregue esta página.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="flex flex-col gap-3">
              <p className="text-sm font-semibold">Enviar novo questionário</p>
              <div className="flex flex-wrap gap-2">
                <ActionForm action={sendQuestionnaire.bind(null, id, "anamnese")}>
                  <SubmitButton variant="outline" size="sm">
                    Anamnese (aluno novo)
                  </SubmitButton>
                </ActionForm>
                <ActionForm action={sendQuestionnaire.bind(null, id, "nova_ficha")}>
                  <SubmitButton variant="outline" size="sm">
                    Nova ficha
                  </SubmitButton>
                </ActionForm>
              </div>
            </CardContent>
          </Card>

          {(rows ?? []).length === 0 && <p className="text-sm text-zinc-500">Nenhum questionário enviado ainda.</p>}

          {(rows ?? []).map((q) => {
            const answers = q.answers as Answers;
            const alerts = healthAlerts(q.kind, answers);
            const st = STATUS[q.status];
            return (
              <Card key={q.id}>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">{KIND_LABEL[q.kind]}</p>
                      <p className="text-xs text-zinc-500">
                        Enviado em {formatDateTime(q.requested_at)}
                        {q.answered_at ? ` · respondido em ${formatDateTime(q.answered_at)}` : ""}
                      </p>
                    </div>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </div>

                  {q.status === "pendente" && (
                    <ShareQuestionnaire id={q.id} studentName={student.full_name} phone={student.phone} kind={q.kind} />
                  )}

                  {alerts.length > 0 && (
                    <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      <p>
                        <span className="font-semibold">Atenção à saúde: </span>o aluno respondeu &quot;Sim&quot; a pergunta(s) de risco. Considere pedir
                        liberação médica antes de iniciar o treino.
                      </p>
                    </div>
                  )}

                  {q.status !== "pendente" && (
                    <dl className="flex flex-col gap-2 text-sm">
                      {QUESTIONS[q.kind].map((question) => {
                        const v = formatAnswer(answers[question.id]);
                        if (!v) return null;
                        return (
                          <div key={question.id}>
                            <dt className="text-xs text-zinc-500">{question.label}</dt>
                            <dd className="whitespace-pre-line text-zinc-900">{v}</dd>
                          </div>
                        );
                      })}
                    </dl>
                  )}

                  <div className="flex flex-wrap items-start gap-2">
                    {q.plan_id && (
                      <Link href={`/treinador/fichas/${q.plan_id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                        <ClipboardList /> Ver a ficha criada
                      </Link>
                    )}
                    {q.status !== "pendente" && (
                      <>
                        <Link href={`/treinador/fichas/importar?aluno=${id}`} className={buttonVariants({ size: "sm" })}>
                          <ClipboardPaste /> {q.status === "usado" ? "Gerar outra ficha com estas respostas" : "Gerar ficha no Claude"}
                        </Link>
                        <ActionForm action={sendQuestionnaire.bind(null, id, q.kind)}>
                          <SubmitButton variant="outline" size="sm">
                            <RotateCcw /> Pedir para o aluno refazer
                          </SubmitButton>
                        </ActionForm>
                      </>
                    )}
                    {q.status === "respondido" && (
                      <ActionForm action={markQuestionnaireUsed.bind(null, id, q.id)}>
                        <SubmitButton variant="outline" size="sm">
                          Marcar como usado
                        </SubmitButton>
                      </ActionForm>
                    )}
                    <ActionForm action={deleteQuestionnaire.bind(null, id, q.id)} confirm="Remover este questionário e as respostas?">
                      <Button type="submit" variant="ghost" size="sm" className="text-red-600">
                        <Trash2 /> Remover
                      </Button>
                    </ActionForm>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
