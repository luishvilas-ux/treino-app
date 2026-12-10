import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  ADHERENCE,
  ADHERENCE_REASONS,
  GOALS,
  INTENSITY,
  labelOf,
  labelsOf,
  PAIN_REGIONS,
  PRIORITY_MUSCLES,
  PROGRESS,
  PROGRESS_AREAS,
  SESSION_TIME,
  type StoredAnswers,
} from "@/lib/feedback/core";

/** Respostas do aluno (autodeclaradas), em leitura. Usado pelo aluno e pelo professor. */
export function AnswersView({ a, compact }: { a: StoredAnswers; compact?: boolean }) {
  const ex = (ids: string[]) => ids.map((id) => a.exercise_names?.[id] ?? "Exercício removido");
  const time = a.session_time === "other" ? (a.session_time_other ?? "Outro") : labelOf(SESSION_TIME, a.session_time);

  return (
    <dl className={compact ? "grid gap-3 text-sm" : "grid gap-4 text-sm sm:grid-cols-2"}>
      <Item label="Satisfação">
        {a.satisfaction ? <Stars n={a.satisfaction} /> : "—"}
      </Item>
      <Item label="Frequência">
        {labelOf(ADHERENCE, a.adherence)}
        {a.adherence_reasons.length > 0 && (
          <List items={[...labelsOf(ADHERENCE_REASONS, a.adherence_reasons.filter((r) => r !== "other")), ...(a.adherence_reasons.includes("other") ? [a.adherence_other ? `Outros: ${a.adherence_other}` : "Outros"] : [])]} />
        )}
      </Item>
      <Item label="Intensidade percebida">{labelOf(INTENSITY, a.intensity)}</Item>
      <Item label="Evolução percebida">
        {labelOf(PROGRESS, a.progress)}
        {a.progress_areas.length > 0 && <List items={labelsOf(PROGRESS_AREAS, a.progress_areas)} />}
      </Item>
      <Item label="Dor ou desconforto" wide>
        {a.has_pain === undefined ? (
          "—"
        ) : a.has_pain ? (
          <div className="flex flex-col gap-1.5 rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-900">
            <p className="font-medium">
              Sim{a.pain_level !== undefined ? ` · intensidade ${a.pain_level}/10` : ""}
            </p>
            {a.pain_regions.length > 0 && <p>Região: {labelsOf(PAIN_REGIONS, a.pain_regions).join(", ")}</p>}
            {a.pain_exercise_ids.length > 0 && <p>Exercícios: {ex(a.pain_exercise_ids).join(", ")}</p>}
            {a.pain_notes && <p className="whitespace-pre-line">“{a.pain_notes}”</p>}
          </div>
        ) : (
          "Não"
        )}
      </Item>
      <Item label="Objetivos para o próximo ciclo" wide>
        {a.goals.length ? (
          <List items={[...labelsOf(GOALS, a.goals.filter((g) => g !== "other")), ...(a.goals.includes("other") ? [a.goals_other ? `Outros: ${a.goals_other}` : "Outros"] : [])]} />
        ) : (
          "—"
        )}
      </Item>
      <Item label="Músculos prioritários">
        {a.priority_muscles.length ? <List items={labelsOf(PRIORITY_MUSCLES, a.priority_muscles)} /> : "—"}
      </Item>
      <Item label="Disponibilidade">
        {a.days_per_week ? `${a.days_per_week} ${a.days_per_week === 1 ? "dia" : "dias"}/semana` : "—"}
        {a.session_time ? ` · ${time}` : ""}
      </Item>
      <Item label="Manter">{a.keep_exercise_ids.length ? <List items={ex(a.keep_exercise_ids)} /> : "—"}</Item>
      <Item label="Substituir">{a.replace_exercise_ids.length ? <List items={ex(a.replace_exercise_ids)} /> : "—"}</Item>
      <Item label="Mais gostou">{a.liked_exercise_ids.length ? <List items={ex(a.liked_exercise_ids)} /> : "—"}</Item>
      <Item label="Teve dificuldade">{a.hard_exercise_ids.length ? <List items={ex(a.hard_exercise_ids)} /> : "—"}</Item>
      {a.suggested_exercises && (
        <Item label="Sugestão de exercícios" wide>
          <p className="whitespace-pre-line">{a.suggested_exercises}</p>
        </Item>
      )}
      <Item label="O que gostaria de melhorar ou modificar" wide>
        {a.final_notes ? <p className="whitespace-pre-line">“{a.final_notes}”</p> : "—"}
      </Item>
    </dl>
  );
}

function Item({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="mb-0.5 text-xs font-medium tracking-wide text-zinc-500 uppercase">{label}</dt>
      <dd className="text-zinc-900">{children}</dd>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {items.map((t, i) => (
        <Badge key={i}>{t}</Badge>
      ))}
    </div>
  );
}

export function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${n} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={i <= n ? "size-4 fill-amber-400 text-amber-400" : "size-4 text-zinc-300"} />
      ))}
    </span>
  );
}
