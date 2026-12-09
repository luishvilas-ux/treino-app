"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { CreditCard, Sparkles } from "lucide-react";
import { fieldValue } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { generatePlanWithAI } from "../ai-actions";

// Mesmo endereço de AI_LINKS.billing (o arquivo de lá é só do servidor).
const BILLING_URL = "https://console.anthropic.com/settings/billing";

type StudentOption = { id: string; full_name: string; is_active: boolean; goal: string | null; notes: string | null };

export function AiPlanForm({
  students,
  libraryCount,
  defaultStudentId,
}: {
  students: StudentOption[];
  libraryCount: number;
  defaultStudentId?: string;
}) {
  const [state, formAction] = useFormAction(generatePlanWithAI);
  const fe = state.fieldErrors ?? {};
  const [studentId, setStudentId] = useState(fieldValue(state, "student_id", defaultStudentId));
  const student = students.find((s) => s.id === studentId);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state.error ? state : undefined} />

      <Field label="Aluno" htmlFor="student_id" error={fe.student_id}>
        <Select id="student_id" name="student_id" value={studentId} onChange={(e) => setStudentId(e.target.value)} required>
          <option value="" disabled>
            Selecione o aluno
          </option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name}
              {!s.is_active ? " (inativo)" : ""}
            </option>
          ))}
        </Select>
      </Field>

      {student && (
        <div className="rounded-lg bg-zinc-50 p-3 text-sm text-zinc-600">
          <p>
            <span className="font-medium text-zinc-800">Objetivo: </span>
            {student.goal || "não informado"}
          </p>
          <p className="mt-1">
            <span className="font-medium text-zinc-800">Restrições: </span>
            {student.notes || "nenhuma"}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            A IA usa essas informações (e a idade). Nome, e-mail e telefone não são enviados.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Sessões (dias)" htmlFor="sessions" error={fe.sessions}>
          <Select id="sessions" name="sessions" defaultValue={fieldValue(state, "sessions", 3)}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "(Treino A)" : `(A a ${String.fromCharCode(64 + n)})`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Minutos por treino" htmlFor="minutes" error={fe.minutes}>
          <Select id="minutes" name="minutes" defaultValue={fieldValue(state, "minutes", 60)}>
            {[30, 45, 60, 75, 90].map((n) => (
              <option key={n} value={n}>
                {n} min
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Nível" htmlFor="level" error={fe.level}>
          <Select id="level" name="level" defaultValue={fieldValue(state, "level", "intermediario")}>
            <option value="iniciante">Iniciante</option>
            <option value="intermediario">Intermediário</option>
            <option value="avancado">Avançado</option>
          </Select>
        </Field>
        <Field label="Equipamentos" htmlFor="equipment" error={fe.equipment}>
          <Select id="equipment" name="equipment" defaultValue={fieldValue(state, "equipment", "academia")}>
            <option value="academia">Academia completa</option>
            <option value="basica">Academia básica</option>
            <option value="casa">Em casa</option>
          </Select>
        </Field>
      </div>

      <Field label="Foco (opcional)" htmlFor="focus" error={fe.focus}>
        <Input id="focus" name="focus" defaultValue={fieldValue(state, "focus", "")} placeholder="Ex.: ênfase em glúteos e posteriores" />
      </Field>

      <Field label="Instruções para a IA (opcional)" htmlFor="instructions" error={fe.instructions}>
        <Textarea
          id="instructions"
          name="instructions"
          rows={3}
          defaultValue={fieldValue(state, "instructions", "")}
          placeholder="Ex.: divisão ABC (empurrar / puxar / pernas), incluir abdômen em todos os treinos, sem agachamento livre."
        />
      </Field>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="allow_new"
          defaultChecked={state.values ? state.values.allow_new === "on" : true}
          className="mt-0.5 size-4 accent-brand-600"
        />
        <span>
          Permitir que a IA crie exercícios que faltam na biblioteca
          <span className="block text-xs text-zinc-500">
            Sua biblioteca tem {libraryCount} {libraryCount === 1 ? "exercício" : "exercícios"}. Os novos entram sem vídeo; você completa depois.
          </span>
        </span>
      </label>

      <SubmitButton size="lg" className="w-full" pendingText="Gerando ficha... (pode levar 1 minuto)">
        <Sparkles /> Gerar ficha
      </SubmitButton>
      <PendingHint />
      <a
        href={BILLING_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mx-auto inline-flex items-center gap-1.5 text-sm text-brand-700 hover:underline"
      >
        <CreditCard className="size-4" /> Ver saldo / colocar créditos da IA
      </a>
    </form>
  );
}

function PendingHint() {
  const { pending } = useFormStatus();
  if (!pending) return <p className="text-center text-xs text-zinc-500">A ficha é criada inativa para você revisar antes de liberar ao aluno.</p>;
  return <p className="text-center text-sm text-zinc-500">A IA está montando os treinos. Não feche esta página.</p>;
}
