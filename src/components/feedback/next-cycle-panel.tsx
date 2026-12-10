import "server-only";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Compass, ExternalLink, Lock } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Stars } from "@/components/feedback/answers-view";
import { SuggestionList } from "@/components/feedback/suggestion-list";
import { PreviousPlanButton } from "@/components/feedback/previous-plan-button";
import {
  ADHERENCE,
  buildSuggestions,
  GOALS,
  INTENSITY,
  labelOf,
  labelsOf,
  PAIN_REGIONS,
  PRIORITY_MUSCLES,
  PROGRESS,
  SESSION_TIME,
} from "@/lib/feedback/core";
import { getRenewalContext } from "@/lib/feedback/data";
import { formatDate } from "@/lib/utils";
import { completeRenewal } from "@/app/treinador/feedbacks/actions";

/**
 * "Orientações para o próximo treinamento": aparece ao montar uma ficha de um aluno
 * que já respondeu o feedback do ciclo anterior. Só informa — nada muda na ficha sozinho.
 */
export async function NextCyclePanel({
  db,
  studentId,
  currentPlanId,
}: {
  db: SupabaseClient<Database>;
  studentId: string;
  currentPlanId?: string;
}) {
  const ctx = await getRenewalContext(db, studentId, currentPlanId);
  if (!ctx) return null;
  const { feedback: fb, answers: a, review, previous } = ctx;
  const names = (ids: string[]) => ids.map((id) => a.exercise_names?.[id] ?? "Exercício removido");
  const suggestions = buildSuggestions(a, { currentSessions: previous?.sessionCount ?? null });
  const linkedHere = !!currentPlanId && fb.next_plan_id === currentPlanId;
  const time = a.session_time === "other" ? (a.session_time_other ?? "Outro") : labelOf(SESSION_TIME, a.session_time);

  return (
    <details open className="group rounded-xl border border-sky-200 bg-sky-50/60 print:hidden">
      <summary className="flex cursor-pointer list-none items-center gap-2 p-3 font-semibold text-sky-900 sm:px-4">
        <Compass className="size-5" />
        <span className="flex-1">Orientações para o próximo treinamento</span>
        <span className="text-xs font-normal text-sky-700 group-open:hidden">mostrar</span>
        <span className="hidden text-xs font-normal text-sky-700 group-open:inline">recolher</span>
      </summary>
      <div className="flex flex-col gap-4 border-t border-sky-100 bg-surface p-3 text-sm sm:p-4">
        <p className="text-xs text-zinc-500">
          Feedback do ciclo “{previous?.plan.name ?? fb.plan_name}”
          {fb.submitted_at && ` · enviado em ${formatDate(fb.submitted_at.slice(0, 10))}`} · autodeclarado pelo aluno
        </p>

        {a.has_pain && (
          <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">
                Alerta de dor/desconforto{a.pain_level != null ? ` · ${a.pain_level}/10` : ""}
              </p>
              {a.pain_regions.length > 0 && <p>Região: {labelsOf(PAIN_REGIONS, a.pain_regions).join(", ")}</p>}
              {a.pain_exercise_ids.length > 0 && <p>Exercícios: {names(a.pain_exercise_ids).join(", ")}</p>}
              {a.pain_notes && <p className="whitespace-pre-line">“{a.pain_notes}”</p>}
            </div>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Fact label="Satisfação">{a.satisfaction ? <Stars n={a.satisfaction} /> : "—"}</Fact>
          <Fact label="Adesão">{labelOf(ADHERENCE, a.adherence)}</Fact>
          <Fact label="Intensidade">{labelOf(INTENSITY, a.intensity)}</Fact>
          <Fact label="Evolução">{labelOf(PROGRESS, a.progress)}</Fact>
          <Fact label="Disponibilidade">
            {a.days_per_week ? `${a.days_per_week} ${a.days_per_week === 1 ? "dia" : "dias"}/semana` : "—"}
          </Fact>
          <Fact label="Tempo por sessão">{a.session_time ? time : "—"}</Fact>
          <Fact label="Objetivos" wide>
            {a.goals.length ? labelsOf(GOALS, a.goals).join(", ") + (a.goals_other ? ` (${a.goals_other})` : "") : "—"}
          </Fact>
          <Fact label="Músculos prioritários" wide>
            {a.priority_muscles.length ? labelsOf(PRIORITY_MUSCLES, a.priority_muscles).join(", ") : "—"}
          </Fact>
          <Fact label="Manter" wide>
            {a.keep_exercise_ids.length ? names(a.keep_exercise_ids).join(", ") : "—"}
          </Fact>
          <Fact label="Substituir" wide>
            {a.replace_exercise_ids.length ? names(a.replace_exercise_ids).join(", ") : "—"}
          </Fact>
        </dl>

        {(a.final_notes || a.suggested_exercises) && (
          <div className="rounded-lg bg-zinc-50 p-2.5">
            <p className="text-xs font-medium text-zinc-500 uppercase">Observações do aluno</p>
            {a.final_notes && <p className="whitespace-pre-line">“{a.final_notes}”</p>}
            {a.suggested_exercises && <p className="mt-1 whitespace-pre-line">Sugestão de exercícios: {a.suggested_exercises}</p>}
          </div>
        )}

        {(review?.technical_notes || review?.recommendations) && (
          <div className="rounded-lg bg-zinc-50 p-2.5">
            <p className="flex items-center gap-1 text-xs font-medium text-zinc-500 uppercase">
              <Lock className="size-3" /> Suas observações técnicas
            </p>
            {review.technical_notes && <p className="whitespace-pre-line">{review.technical_notes}</p>}
            {review.recommendations && <p className="mt-1 whitespace-pre-line">Recomendações: {review.recommendations}</p>}
          </div>
        )}

        {suggestions.length > 0 && <SuggestionList items={suggestions} />}

        <div className="flex flex-wrap items-center gap-2">
          {previous && <PreviousPlanButton name={previous.plan.name} exercises={previous.exercises} />}
          <Link
            href={`/treinador/feedbacks/${fb.id}`}
            className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline"
          >
            Feedback completo <ExternalLink className="size-3.5" />
          </Link>
          <span className="flex-1" />
          {currentPlanId &&
            (linkedHere ? (
              <Badge tone="success">
                <CheckCircle2 className="size-3" /> Renovação concluída
              </Badge>
            ) : (
              <ActionForm
                action={completeRenewal.bind(null, fb.id, currentPlanId)}
                confirm="Concluir a renovação? O feedback será vinculado a esta ficha como o novo ciclo do aluno. Nada nos exercícios é alterado."
              >
                <SubmitButton size="sm">
                  <CheckCircle2 /> Concluir renovação
                </SubmitButton>
              </ActionForm>
            ))}
        </div>
      </div>
    </details>
  );
}

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="font-medium text-zinc-900">{children}</dd>
    </div>
  );
}
