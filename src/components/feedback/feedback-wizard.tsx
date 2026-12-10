"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, Mic, MicOff, Save, Star } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { FormMessage } from "@/components/ui/form-message";
import { cn } from "@/lib/utils";
import {
  ADHERENCE,
  ADHERENCE_REASONS,
  GOALS,
  INTENSITY,
  isLowAdherence,
  PAIN_REGIONS,
  PRIORITY_MUSCLES,
  PROGRESS,
  PROGRESS_AREAS,
  SESSION_TIME,
  type FeedbackAnswers,
  type QuestionKey,
} from "@/lib/feedback/core";
import { saveFeedback } from "@/app/aluno/feedback/actions";

type Exercise = { id: string; name: string; session: string };

const STEPS = [
  { title: "Experiência com o treino atual", keys: ["satisfaction", "adherence", "intensity"] },
  { title: "Evolução e dificuldades", keys: ["progress", "pain"] },
  { title: "Objetivos e disponibilidade", keys: ["goals", "availability"] },
  { title: "Preferências e conclusão", keys: ["exercises", "final_notes"] },
] as const satisfies readonly { title: string; keys: readonly QuestionKey[] }[];

const STARS = ["Muito ruim", "Ruim", "Regular", "Bom", "Excelente"];

export function FeedbackWizard({
  planId,
  planName,
  exercises,
  initial,
  initialStatus,
  required,
}: {
  planId: string;
  planName: string;
  exercises: Exercise[];
  initial: FeedbackAnswers;
  initialStatus: string | null;
  required: string[];
}) {
  const [a, setA] = useState<FeedbackAnswers>(initial);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState(initialStatus);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);
  const alreadySent = status === "submitted";

  const set = <K extends keyof FeedbackAnswers>(k: K, v: FeedbackAnswers[K]) => {
    setA((prev) => ({ ...prev, [k]: v }));
    setSaved(null);
  };
  const toggle = (k: keyof FeedbackAnswers, v: string) => {
    const list = (a[k] as string[]) ?? [];
    set(k, (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]) as never);
  };
  const req = (k: QuestionKey) => required.includes(k);

  /** O que falta (obrigatório) nesta etapa — validação leve no aparelho; o servidor valida de novo. */
  function missingIn(s: number) {
    const m: string[] = [];
    for (const k of STEPS[s].keys) {
      if (!req(k)) continue;
      if (k === "satisfaction" && a.satisfaction === undefined) m.push("satisfação");
      if (k === "adherence" && a.adherence === undefined) m.push("frequência");
      if (k === "intensity" && a.intensity === undefined) m.push("intensidade");
      if (k === "progress" && a.progress === undefined) m.push("evolução");
      if (k === "pain" && (a.has_pain === undefined || (a.has_pain && a.pain_level === undefined)))
        m.push(a.has_pain ? "intensidade do desconforto" : "dor ou desconforto");
      if (k === "goals" && a.goals.length === 0) m.push("objetivos");
      if (k === "availability" && (a.days_per_week === undefined || a.session_time === undefined)) m.push("disponibilidade");
      if (
        k === "exercises" &&
        a.keep_exercise_ids.length + a.replace_exercise_ids.length + a.liked_exercise_ids.length + a.hard_exercise_ids.length === 0
      )
        m.push("preferências de exercícios");
      if (k === "final_notes" && !a.final_notes) m.push("comentário final");
    }
    return m;
  }

  function go(next: number) {
    setError(null);
    if (next > step) {
      const m = missingIn(step);
      if (m.length) {
        setError(`Para continuar, responda: ${m.join(", ")}.`);
        return;
      }
      // Rascunho salvo no servidor a cada etapa (não fica nada sensível guardado no aparelho).
      if (!alreadySent) {
        const snapshot = a;
        start(async () => {
          const r = await saveFeedback(planId, snapshot, "draft");
          if (r.ok) {
            setStatus(r.status);
            setSaved("Rascunho salvo");
          } else setSaved("Não foi possível salvar o rascunho agora — suas respostas continuam aqui.");
        });
      }
    }
    setStep(next);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function saveDraft() {
    setError(null);
    start(async () => {
      const r = await saveFeedback(planId, a, "draft");
      if (r.ok) {
        setStatus(r.status);
        setSaved(r.status === "submitted" ? "Alterações salvas" : "Rascunho salvo");
      } else setError(r.error);
    });
  }

  function submit() {
    setError(null);
    const m = missingIn(step);
    if (m.length) {
      setError(`Para enviar, responda: ${m.join(", ")}.`);
      return;
    }
    start(async () => {
      const r = await saveFeedback(planId, a, "submit");
      if (r.ok) {
        setStatus(r.status);
        setDone(true);
        topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        setError(r.error);
        if (r.missing?.length) {
          const first = STEPS.findIndex((s) => s.keys.some((k) => r.missing!.includes(k)));
          if (first >= 0) setStep(first);
        }
      }
    });
  }

  if (done) {
    return (
      <div ref={topRef}>
        <Card className="flex flex-col items-center p-8 text-center">
          <div className="mb-4 rounded-full bg-brand-50 p-4 text-brand-600">
            <CheckCircle2 className="size-10" />
          </div>
          <h2 className="text-xl font-bold">Obrigado pelo seu feedback! 🙌</h2>
          <p className="mt-2 max-w-sm text-zinc-600">
            Suas respostas foram enviadas ao seu professor e vão ajudar a preparar o próximo treino. Você pode continuar
            treinando normalmente com a ficha atual.
          </p>
          <p className="mt-2 max-w-sm text-sm text-zinc-500">
            Se quiser mudar alguma resposta, é possível editar até o professor concluir a análise.
          </p>
          <div className="mt-6 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Link href="/aluno" className={buttonVariants({ size: "lg" })}>
              Voltar aos treinos
            </Link>
            <Button variant="outline" size="lg" onClick={() => { setDone(false); setStep(0); }}>
              Revisar respostas
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const pct = Math.round(((step + 1) / STEPS.length) * 100);

  return (
    <div ref={topRef} className="flex scroll-mt-20 flex-col gap-5">
      {/* Progresso */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-sm">
          <span className="font-medium text-zinc-700">
            Etapa {step + 1} de {STEPS.length}
          </span>
          <span className="text-zinc-500">{pending ? "Salvando…" : saved}</span>
        </div>
        <div
          className="h-2.5 overflow-hidden rounded-full bg-zinc-100"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso do formulário"
        >
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <h2 className="mt-3 text-lg font-semibold">{STEPS[step].title}</h2>
        <p className="text-xs text-zinc-500">{planName}</p>
        {alreadySent && (
          <p className="mt-2 rounded-lg bg-sky-50 p-2 text-sm text-sky-800">
            Você já enviou este feedback. Pode ajustar as respostas e salvar de novo.
          </p>
        )}
      </div>

      {step === 0 && (
        <>
          <Question title="Como você avalia o treino deste ciclo?" required={req("satisfaction")}>
            <div className="flex justify-between gap-1" role="radiogroup" aria-label="Satisfação de 1 a 5 estrelas">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={a.satisfaction === n}
                  aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"} — ${STARS[n - 1]}`}
                  onClick={() => set("satisfaction", n)}
                  className="flex flex-1 flex-col items-center gap-1 rounded-xl py-2 active:bg-zinc-50"
                >
                  <Star
                    className={cn(
                      "size-10 transition-colors",
                      a.satisfaction !== undefined && n <= a.satisfaction ? "fill-amber-400 text-amber-400" : "text-zinc-300",
                    )}
                  />
                </button>
              ))}
            </div>
            <p className="text-center text-sm font-medium text-zinc-600">
              {a.satisfaction ? STARS[a.satisfaction - 1] : "Toque nas estrelas"}
            </p>
          </Question>

          <Question title="Quantos dos treinos planejados você conseguiu fazer?" required={req("adherence")}>
            <Options options={ADHERENCE} value={a.adherence} onChange={(v) => set("adherence", v)} />
            {isLowAdherence(a.adherence) && (
              <div className="mt-2 flex flex-col gap-2">
                <p className="text-sm text-zinc-600">O que atrapalhou? (opcional, pode marcar mais de um)</p>
                <Chips options={ADHERENCE_REASONS} values={a.adherence_reasons} onToggle={(v) => toggle("adherence_reasons", v)} />
                {a.adherence_reasons.includes("other") && (
                  <Input
                    placeholder="Conte rapidamente"
                    maxLength={300}
                    value={a.adherence_other ?? ""}
                    onChange={(e) => set("adherence_other", e.target.value)}
                  />
                )}
              </div>
            )}
          </Question>

          <Question title="Como você sentiu a intensidade dos treinos?" required={req("intensity")}>
            <Options options={INTENSITY} value={a.intensity} onChange={(v) => set("intensity", v)} />
          </Question>
        </>
      )}

      {step === 1 && (
        <>
          <Question title="Quanta evolução você percebeu?" required={req("progress")}>
            <Options options={PROGRESS} value={a.progress} onChange={(v) => set("progress", v)} columns />
            {a.progress && a.progress !== "none" && (
              <div className="mt-2 flex flex-col gap-2">
                <p className="text-sm text-zinc-600">Em quais áreas? (opcional)</p>
                <Chips options={PROGRESS_AREAS} values={a.progress_areas} onToggle={(v) => toggle("progress_areas", v)} />
              </div>
            )}
          </Question>

          <Question title="Sentiu alguma dor ou desconforto durante os treinos?" required={req("pain")}>
            <div className="grid grid-cols-2 gap-2">
              <BigOption selected={a.has_pain === false} onClick={() => set("has_pain", false)}>
                🙂 Não
              </BigOption>
              <BigOption selected={a.has_pain === true} onClick={() => set("has_pain", true)}>
                🤕 Sim
              </BigOption>
            </div>
            {a.has_pain && (
              <div className="mt-3 flex flex-col gap-4 rounded-xl bg-zinc-50 p-3">
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium">Onde?</p>
                  <Chips options={PAIN_REGIONS} values={a.pain_regions} onToggle={(v) => toggle("pain_regions", v)} />
                </div>
                {exercises.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm font-medium">Em algum exercício? (opcional)</p>
                    <Chips
                      options={exercises.map((e) => ({ value: e.id, label: e.name }))}
                      values={a.pain_exercise_ids}
                      onToggle={(v) => toggle("pain_exercise_ids", v)}
                    />
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium">
                    Intensidade do desconforto: <strong>{a.pain_level ?? "—"}</strong>/10
                  </p>
                  <div className="grid grid-cols-11 gap-1">
                    {Array.from({ length: 11 }, (_, n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={`Intensidade ${n}`}
                        aria-pressed={a.pain_level === n}
                        onClick={() => set("pain_level", n)}
                        className={cn(
                          "h-10 rounded-lg border text-sm font-medium",
                          a.pain_level === n
                            ? n >= 7
                              ? "border-red-600 bg-red-600 text-white"
                              : "border-amber-500 bg-amber-500 text-white"
                            : "border-zinc-200 bg-surface text-zinc-700",
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between text-xs text-zinc-500">
                    <span>Leve</span>
                    <span>Muito forte</span>
                  </div>
                </div>
                <Textarea
                  placeholder="Quer contar mais? (opcional) Ex.: quando começa, se piora em algum movimento…"
                  maxLength={1000}
                  value={a.pain_notes ?? ""}
                  onChange={(e) => set("pain_notes", e.target.value)}
                />
                <p className="text-xs text-zinc-500">
                  Seu professor vai receber este alerta para ajustar o treino. Se a dor for forte ou persistir, procure
                  um profissional de saúde.
                </p>
              </div>
            )}
          </Question>
        </>
      )}

      {step === 2 && (
        <>
          <Question title="O que você quer para o próximo ciclo?" required={req("goals")} hint="Pode marcar mais de um">
            <Chips options={GOALS} values={a.goals} onToggle={(v) => toggle("goals", v)} />
            {a.goals.includes("other") && (
              <Input
                className="mt-2"
                placeholder="Qual?"
                maxLength={300}
                value={a.goals_other ?? ""}
                onChange={(e) => set("goals_other", e.target.value)}
              />
            )}
          </Question>

          <Question title="Algum grupo muscular para priorizar?" hint="Opcional">
            <Chips options={PRIORITY_MUSCLES} values={a.priority_muscles} onToggle={(v) => toggle("priority_muscles", v)} />
          </Question>

          <Question title="Quantos dias por semana você consegue treinar?" required={req("availability")}>
            <div className="grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={a.days_per_week === n}
                  onClick={() => set("days_per_week", n)}
                  className={cn(
                    "h-12 rounded-xl border text-base font-semibold",
                    a.days_per_week === n ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-200 bg-surface",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </Question>

          <Question title="Quanto tempo por treino?" required={req("availability")}>
            <Chips options={SESSION_TIME} values={a.session_time ? [a.session_time] : []} onToggle={(v) => set("session_time", v as FeedbackAnswers["session_time"])} />
            {a.session_time === "other" && (
              <Input
                className="mt-2"
                placeholder="Ex.: 20 minutos, 2 horas…"
                maxLength={60}
                value={a.session_time_other ?? ""}
                onChange={(e) => set("session_time_other", e.target.value)}
              />
            )}
          </Question>
        </>
      )}

      {step === 3 && (
        <>
          <Question
            title="Sobre os exercícios da ficha atual"
            required={req("exercises")}
            hint="Marque só o que quiser. Toque de novo para desmarcar."
          >
            {exercises.length === 0 ? (
              <p className="text-sm text-zinc-500">Esta ficha não tem exercícios cadastrados.</p>
            ) : (
              <div className="flex flex-col divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                {exercises.map((e) => (
                  <ExerciseRow key={e.id} exercise={e} a={a} setA={(next) => { setA(next); setSaved(null); }} />
                ))}
              </div>
            )}
          </Question>

          <Question title="Quer sugerir algum exercício novo?" hint="Opcional">
            <Textarea
              maxLength={1000}
              placeholder="Ex.: gostaria de fazer mais exercícios com kettlebell"
              value={a.suggested_exercises ?? ""}
              onChange={(e) => set("suggested_exercises", e.target.value)}
            />
          </Question>

          <Question
            title="Existe algo que você gostaria de melhorar ou modificar no seu próximo treinamento?"
            required={req("final_notes")}
            hint={req("final_notes") ? undefined : "Opcional"}
          >
            <VoiceTextarea value={a.final_notes ?? ""} onChange={(v) => set("final_notes", v)} />
          </Question>
        </>
      )}

      {error && <FormMessage state={{ error }} />}

      {/* Navegação */}
      <div className="sticky bottom-20 z-10 -mx-1 flex gap-2 rounded-xl bg-surface/95 p-1 backdrop-blur">
        {step > 0 && (
          <Button variant="outline" size="lg" onClick={() => go(step - 1)} disabled={pending}>
            <ArrowLeft /> Voltar
          </Button>
        )}
        {step < STEPS.length - 1 ? (
          <Button size="lg" className="flex-1" onClick={() => go(step + 1)} disabled={pending}>
            Continuar <ArrowRight />
          </Button>
        ) : (
          <Button size="lg" className="flex-1" onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Check />} {alreadySent ? "Salvar alterações" : "Enviar feedback"}
          </Button>
        )}
      </div>
      {!alreadySent && (
        <button
          type="button"
          onClick={saveDraft}
          disabled={pending}
          className="-mt-2 inline-flex items-center justify-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-800"
        >
          <Save className="size-4" /> Salvar e terminar depois
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function Question({
  title,
  required,
  hint,
  children,
}: {
  title: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div>
        <p className="font-medium text-zinc-900">
          {title}
          {required && <span className="text-red-600" aria-label="obrigatória"> *</span>}
        </p>
        {hint && <p className="text-xs text-zinc-500">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

function BigOption({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex min-h-12 items-center gap-2 rounded-xl border px-4 py-3 text-left text-base font-medium transition-colors",
        selected ? "border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-600/20" : "border-zinc-200 bg-surface active:bg-zinc-50",
      )}
    >
      {children}
    </button>
  );
}

function Options<V extends string>({
  options,
  value,
  onChange,
  columns,
}: {
  options: readonly { value: V; label: string; emoji: string }[];
  value: V | undefined;
  onChange: (v: V) => void;
  columns?: boolean;
}) {
  return (
    <div className={cn("grid gap-2", columns ? "grid-cols-2" : "grid-cols-1")}>
      {options.map((o) => (
        <BigOption key={o.value} selected={value === o.value} onClick={() => onChange(o.value)}>
          <span className="text-xl" aria-hidden>
            {o.emoji}
          </span>
          {o.label}
        </BigOption>
      ))}
    </div>
  );
}

function Chips({
  options,
  values,
  onToggle,
}: {
  options: readonly { value: string; label: string }[];
  values: readonly string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = values.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(o.value)}
            className={cn(
              "min-h-10 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
              on ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 bg-surface text-zinc-700 active:bg-zinc-50",
            )}
          >
            {on && <Check className="mr-1 -ml-0.5 inline size-3.5" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const EX_TAGS = [
  { key: "keep_exercise_ids", label: "Manter", on: "border-brand-600 bg-brand-600 text-white" },
  { key: "replace_exercise_ids", label: "Substituir", on: "border-amber-500 bg-amber-500 text-white" },
  { key: "liked_exercise_ids", label: "Mais gostei", on: "border-sky-600 bg-sky-600 text-white dark:text-zinc-50" },
  { key: "hard_exercise_ids", label: "Tive dificuldade", on: "border-zinc-700 bg-zinc-700 text-white dark:text-zinc-50" },
] as const;

function ExerciseRow({ exercise, a, setA }: { exercise: Exercise; a: FeedbackAnswers; setA: (a: FeedbackAnswers) => void }) {
  function toggleTag(key: (typeof EX_TAGS)[number]["key"]) {
    const has = a[key].includes(exercise.id);
    const next = { ...a, [key]: has ? a[key].filter((x) => x !== exercise.id) : [...a[key], exercise.id] };
    // Manter e Substituir não combinam.
    if (!has && key === "keep_exercise_ids") next.replace_exercise_ids = next.replace_exercise_ids.filter((x) => x !== exercise.id);
    if (!has && key === "replace_exercise_ids") next.keep_exercise_ids = next.keep_exercise_ids.filter((x) => x !== exercise.id);
    setA(next);
  }
  return (
    <div className="flex flex-col gap-2 p-3">
      <p className="text-sm font-medium">
        {exercise.name} <span className="font-normal text-zinc-400">· {exercise.session}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {EX_TAGS.map((t) => {
          const on = a[t.key].includes(exercise.id);
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={on}
              aria-label={`${t.label}: ${exercise.name}`}
              onClick={() => toggleTag(t.key)}
              className={cn(
                "min-h-9 rounded-full border px-3 py-1.5 text-xs font-medium",
                on ? t.on : "border-zinc-300 bg-surface text-zinc-600",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Reconhecimento de voz do navegador (Chrome/Android/Safari). Só aparece se o aparelho suportar,
// e só grava quando o aluno toca no microfone.
type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

function getRecognition(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function VoiceTextarea({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só dá para saber no navegador
    setSupported(!!getRecognition());
    return () => recRef.current?.stop();
  }, []);

  function toggle() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const Rec = getRecognition();
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.continuous = true;
    rec.onresult = (e) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) text += e.results[i][0].transcript;
      if (text) {
        const cur = valueRef.current;
        onChange((cur ? `${cur.trimEnd()} ` : "") + text.trim());
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  }

  return (
    <div className="flex flex-col gap-2">
      <Textarea rows={4} maxLength={2000} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Escreva aqui…" />
      {supported && (
        <Button variant={listening ? "destructive-outline" : "outline"} onClick={toggle} className="self-start">
          {listening ? <MicOff /> : <Mic />} {listening ? "Parar de gravar" : "Falar em vez de digitar"}
        </Button>
      )}
    </div>
  );
}
