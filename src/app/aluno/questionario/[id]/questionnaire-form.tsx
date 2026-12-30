"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { QUESTIONS, type Answers, type Question, type QuestionnaireKind } from "@/lib/questionnaire/core";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { saveQuestionnaire } from "../actions";

export function QuestionnaireForm({ id, kind }: { id: string; kind: QuestionnaireKind }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>({});
  const [missing, setMissing] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const questions = QUESTIONS[kind];

  const set = (qid: string, v: string | string[]) => setAnswers((a) => ({ ...a, [qid]: v }));

  function submit() {
    setError(null);
    const lacking = questions.filter((q) => q.required && !answers[q.id]?.length).map((q) => q.id);
    if (lacking.length) {
      setMissing(lacking);
      setError("Responda as perguntas marcadas com * para enviar.");
      document.getElementById(`q-${lacking[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setMissing([]);
    start(async () => {
      const res = await saveQuestionnaire(id, answers);
      if (res.ok) router.refresh();
      else setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {questions.map((q) => (
        <Card key={q.id} id={`q-${q.id}`} className={cn("flex flex-col gap-2 p-4", missing.includes(q.id) && "border-red-300")}>
          <p className="text-sm font-medium text-zinc-900">
            {q.label} {q.required && <span className="text-red-600">*</span>}
          </p>
          {q.hint && <p className="text-xs text-zinc-500">{q.hint}</p>}
          <Input question={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} />
        </Card>
      ))}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <Button size="lg" className="w-full" onClick={submit} disabled={pending}>
        <Send /> {pending ? "Enviando..." : "Enviar respostas"}
      </Button>
      <p className="text-center text-xs text-zinc-500">Suas respostas ficam visíveis só para você e seu treinador.</p>
    </div>
  );
}

function Input({ question: q, value, onChange }: { question: Question; value: string | string[] | undefined; onChange: (v: string | string[]) => void }) {
  if (q.type === "text") {
    return (
      <Textarea
        rows={2}
        maxLength={2000}
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={q.placeholder}
      />
    );
  }
  const options = q.type === "yesno" ? ["Sim", "Não"] : q.options;
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const multi = q.type === "multi";
  return (
    <div className="flex flex-wrap gap-2" role={multi ? "group" : "radiogroup"}>
      {options.map((o) => {
        const on = selected.includes(o);
        return (
          <button
            key={o}
            type="button"
            role={multi ? "checkbox" : "radio"}
            aria-checked={on}
            onClick={() => onChange(multi ? (on ? selected.filter((x) => x !== o) : [...selected, o]) : o)}
            className={cn(
              "rounded-full border px-3.5 py-2 text-sm transition-colors",
              on ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50",
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}
