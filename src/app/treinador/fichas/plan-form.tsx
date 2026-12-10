"use client";

import { useState } from "react";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import type { WorkoutPlan } from "@/lib/database.types";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";

type StudentOption = { id: string; full_name: string; is_active: boolean };

export function PlanForm({
  action,
  plan,
  students,
  defaultStudentId,
  submitLabel,
  onSuccess,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  plan?: Pick<WorkoutPlan, "name" | "description" | "start_date" | "end_date" | "is_active"> & { is_template?: boolean };
  /** Só na criação: lista de alunos para escolher. */
  students?: StudentOption[];
  defaultStudentId?: string;
  submitLabel: string;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useFormAction(action, onSuccess);
  const fe = state.fieldErrors ?? {};
  const isCreate = !plan;
  const [studentId, setStudentId] = useState(String(fieldValue(state, "student_id", defaultStudentId) ?? ""));
  const isTemplate = plan ? !!plan.is_template : studentId === "modelo";

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state.error ? state : undefined} />

      {isCreate && students && (
        <Field label="Aluno" htmlFor="student_id" error={fe.student_id}>
          <Select
            id="student_id"
            name="student_id"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            aria-invalid={!!fe.student_id}
            required
          >
            <option value="" disabled>
              Selecione o aluno
            </option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
                {!s.is_active ? " (inativo)" : ""}
              </option>
            ))}
            <option value="eu">Eu (meus treinos)</option>
            <option value="modelo">Ficha modelo (sem aluno, para reaproveitar)</option>
          </Select>
        </Field>
      )}

      <Field label="Nome da ficha" htmlFor="name" error={fe.name}>
        <Input id="name" name="name" defaultValue={fieldValue(state, "name", plan?.name)} placeholder="Ex.: Hipertrofia — Bloco 1" required aria-invalid={!!fe.name} />
      </Field>

      <Field label="Descrição / orientações gerais" htmlFor="description" error={fe.description}>
        <Textarea
          id="description"
          name="description"
          rows={3}
          defaultValue={fieldValue(state, "description", plan?.description)}
          placeholder="Ex.: Aquecimento de 10 min na esteira antes de cada treino."
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Início" htmlFor="start_date" error={fe.start_date}>
          <Input id="start_date" name="start_date" type="date" defaultValue={fieldValue(state, "start_date", plan?.start_date)} />
        </Field>
        <Field label="Término" htmlFor="end_date" error={fe.end_date}>
          <Input id="end_date" name="end_date" type="date" defaultValue={fieldValue(state, "end_date", plan?.end_date)} />
        </Field>
      </div>

      {isCreate && (
        <Field label="Sessões iniciais" htmlFor="initial_sessions" hint="Você pode adicionar ou remover sessões depois." error={fe.initial_sessions}>
          <Select id="initial_sessions" name="initial_sessions" defaultValue={fieldValue(state, "initial_sessions", 3)}>
            <option value="0">Nenhuma</option>
            <option value="1">1 (Treino A)</option>
            <option value="2">2 (A e B)</option>
            <option value="3">3 (A, B e C)</option>
            <option value="4">4 (A a D)</option>
            <option value="5">5 (A a E)</option>
            <option value="6">6 (A a F)</option>
          </Select>
        </Field>
      )}

      {isTemplate ? (
        <p className="rounded-lg bg-violet-50 p-3 text-sm text-violet-900">
          <strong>Ficha modelo:</strong> não aparece para nenhum aluno. Depois, use o botão &quot;Usar modelo&quot; para copiar para
          um aluno.
        </p>
      ) : (
      <label className="flex items-start gap-3 rounded-lg border border-zinc-200 p-3">
        <input
          type="checkbox"
          name="is_active"
          defaultChecked={state.values ? state.values.is_active === "on" : plan ? plan.is_active : true}
          className="mt-0.5 size-5 accent-brand-600"
        />
        <span className="text-sm">
          <span className="font-medium">Ficha ativa</span>
          <span className="block text-zinc-500">Fichas ativas aparecem para o aluno no app.</span>
        </span>
      </label>
      )}

      <SubmitButton size="lg" className="w-full sm:w-auto sm:self-end" pendingText="Salvando...">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
