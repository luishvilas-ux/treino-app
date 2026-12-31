import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AlertTriangle, CalendarDays, Target, Trophy } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { ListSkeleton } from "@/components/ui/skeleton";
import { FormMessage } from "@/components/ui/form-message";
import { deadlineLabel, formatDate, planDeadline, plural } from "@/lib/utils";
import { PlanBuilder } from "./plan-builder";
import { PlanToolbar } from "./plan-toolbar";
import type { BuilderSession } from "./types";
import { NextCyclePanel } from "@/components/feedback/next-cycle-panel";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { requestFeedback } from "@/app/treinador/feedbacks/actions";
import { activatePlan } from "../actions";
import { MessageSquareHeart } from "lucide-react";

export const metadata: Metadata = { title: "Montar ficha" };

export default function PlanPage({ params, searchParams }: PageProps<"/treinador/fichas/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <PlanLoader params={params} searchParams={searchParams as Promise<{ copiada?: string; ia?: string; faltou?: string }>} />
    </Suspense>
  );
}

async function PlanLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ copiada?: string; ia?: string; faltou?: string; usar?: string; aluno?: string }>;
}) {
  const [{ id }, { copiada, ia, faltou, usar, aluno }] = await Promise.all([params, searchParams]);
  const { supabase, profile } = await requireTrainer();

  const [{ data: plan }, { data: library }, { data: students }, { count: doneCount }] = await Promise.all([
    supabase
      .from("workout_plans")
      .select(
        `id, name, description, is_active, is_template, start_date, end_date,
         student:profiles!workout_plans_student_id_fkey(id, full_name, goal, notes),
         sessions:workout_sessions(id, name, description, position,
           exercises:session_exercises(*,
             exercise:exercises(id, name, muscle_group, video_url, is_archived)))`,
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("exercises").select("id, name, muscle_group").eq("is_archived", false).order("name"),
    supabase
      .from("profiles")
      .select("id, full_name, is_active")
      .eq("role", "student")
      .order("is_active", { ascending: false })
      .order("full_name"),
    supabase
      .from("workout_logs")
      .select("id", { count: "exact", head: true })
      .eq("plan_id", id)
      .not("finished_at", "is", null),
  ]);

  if (!plan || (!plan.student && !plan.is_template)) notFound();
  const deadline = planDeadline(plan.end_date);

  const sessions: BuilderSession[] = [...plan.sessions]
    .sort((a, b) => a.position - b.position)
    .map((s) => ({ ...s, exercises: [...s.exercises].sort((a, b) => a.position - b.position) }));

  const student = plan.student;
  // Ficha do próprio treinador ("Meus treinos"): não há página de aluno para ele.
  const isMine = !!student && student.id === profile.id;

  return (
    <>
      <PageHeader
        backHref={isMine ? "/treinador/fichas" : student ? `/treinador/alunos/${student.id}` : "/treinador/fichas?status=modelos"}
        backLabel={isMine ? "Fichas" : student ? student.full_name : "Fichas modelo"}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {plan.name}
            {plan.is_template ? (
              <Badge tone="technique">Ficha modelo</Badge>
            ) : (
              <Badge tone={plan.is_active ? "success" : "neutral"}>{plan.is_active ? "Ativa" : "Inativa"}</Badge>
            )}
          </span>
        }
        description={
          plan.is_template || !student ? (
            "Modelo sem aluno: monte os treinos e depois use o botão \"Usar modelo\" para copiar para um aluno."
          ) : (
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {isMine ? (
              <Link href="/aluno" className="font-medium text-brand-700 hover:underline">
                Minha ficha · abrir em Meus treinos
              </Link>
            ) : (
              <Link href={`/treinador/alunos/${student.id}`} className="hover:text-zinc-900 hover:underline">
                {student.full_name}
              </Link>
            )}
            {student.goal && (
              <span className="inline-flex items-center gap-1">
                <Target className="size-3.5" /> {student.goal}
              </span>
            )}
            {(plan.start_date || plan.end_date) && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="size-3.5" />
                {plan.start_date ? formatDate(plan.start_date) : "…"} – {plan.end_date ? formatDate(plan.end_date) : "…"}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Trophy className="size-3.5" /> {plural(doneCount ?? 0, "treino feito", "treinos feitos")}
            </span>
            {deadline && deadline.status !== "ok" && plan.is_active && (
              <Badge tone={deadline.status === "expired" ? "danger" : "warning"}>{deadlineLabel(deadline.days)}</Badge>
            )}
          </span>
          )
        }
        actions={
          <PlanToolbar
            plan={plan}
            students={students ?? []}
            openUse={!!usar && plan.is_template}
            defaultTarget={aluno}
          />
        }
      />

      <div className="flex flex-col gap-4">
        {ia && (
          <FormMessage
            state={{
              success:
                (ia === "claude"
                  ? "Ficha importada do Claude! "
                  : "Ficha gerada pela IA! ") +
                "Ela está inativa: revise exercícios, séries e cargas, ajuste o que quiser e ative quando estiver pronta." +
                (faltou ? ` Atenção: ${faltou} exercício(s) não estavam na biblioteca e ficaram de fora.` : ""),
            }}
          />
        )}
        {copiada && (
          <FormMessage state={{ success: "Ficha duplicada! Ela foi criada como inativa: revise e ative quando estiver pronta." }} />
        )}

        {student?.notes && (
          <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>
              <span className="font-semibold">Restrições do aluno: </span>
              <span className="whitespace-pre-line">{student.notes}</span>
            </p>
          </div>
        )}

        {student && !plan.is_template && <NextCyclePanel db={supabase} studentId={student.id} currentPlanId={plan.id} />}

        {student && !plan.is_template && !plan.is_active && (
          <ActionForm
            action={activatePlan.bind(null, plan.id)}
            confirm="Ativar esta ficha? O aluno passa a vê-la no app."
            className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 p-3 print:hidden"
          >
            <p className="flex-1 text-sm text-brand-900">Ficha em rascunho: o aluno ainda não a vê. Confira os exercícios abaixo e, estando certo, libere.</p>
            <SubmitButton size="sm">Ativar ficha agora</SubmitButton>
          </ActionForm>
        )}

        {student && !plan.is_template && plan.is_active && (
          <ActionForm action={requestFeedback.bind(null, plan.id)} className="flex flex-wrap items-center gap-2 print:hidden">
            <SubmitButton size="sm" variant="ghost">
              <MessageSquareHeart /> Solicitar feedback deste ciclo ao aluno
            </SubmitButton>
          </ActionForm>
        )}

        {plan.description && <p className="text-sm whitespace-pre-line text-zinc-600">{plan.description}</p>}

        <PlanBuilder planId={plan.id} sessions={sessions} library={library ?? []} />
      </div>
    </>
  );
}
