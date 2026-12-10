"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Copy, Pencil, Power, Share2, Trash2 } from "lucide-react";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import type { WorkoutPlan } from "@/lib/database.types";
import { Button, buttonVariants } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { deletePlan, duplicatePlan, setPlanActive, updatePlan } from "../actions";
import { PlanForm } from "../plan-form";
import type { StudentOption } from "./types";

type PlanData = Pick<WorkoutPlan, "id" | "name" | "description" | "is_active" | "is_template" | "start_date" | "end_date"> & {
  student: { id: string } | null;
};

export function PlanToolbar({
  plan,
  students,
  openUse = false,
  defaultTarget,
}: {
  plan: PlanData;
  students: StudentOption[];
  /** Abre direto o "Usar modelo" (vindo de "Nova ficha" → modelo). */
  openUse?: boolean;
  defaultTarget?: string;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(openUse);
  const [message, setMessage] = useState<ActionState>();
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<ActionState>) =>
    startTransition(async () => {
      setMessage(await fn());
    });

  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
          <Pencil /> Editar
        </Button>
        <Button variant={plan.is_template ? "primary" : "outline"} size="sm" onClick={() => setDuplicateOpen(true)}>
          <Copy /> {plan.is_template ? "Usar modelo" : "Duplicar"}
        </Button>
        <Link href={`/treinador/fichas/${plan.id}/imprimir`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Share2 /> PDF / WhatsApp
        </Link>
        {!plan.is_template && (
        <Button
          variant={plan.is_active ? "outline" : "primary"}
          size="sm"
          disabled={pending}
          onClick={() => run(() => setPlanActive(plan.id, !plan.is_active))}
        >
          <Power /> {plan.is_active ? "Desativar" : "Ativar"}
        </Button>
        )}
        <Button
          variant="destructive-outline"
          size="sm"
          disabled={pending}
          aria-label="Excluir ficha"
          onClick={() => {
            if (
              window.confirm(
                plan.is_template
                  ? `Excluir o modelo "${plan.name}"? As fichas já criadas a partir dele continuam.`
                  : `Excluir a ficha "${plan.name}"? O histórico de treinos do aluno é mantido.`,
              )
            ) {
              run(() => deletePlan(plan.id));
            }
          }}
        >
          <Trash2 />
        </Button>
      </div>
      {message && (message.error || message.success) && <FormMessage state={message} />}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Dados da ficha">
        <PlanForm
          action={updatePlan.bind(null, plan.id)}
          plan={plan}
          submitLabel="Salvar"
          onSuccess={() => setEditOpen(false)}
        />
      </Modal>

      <Modal
        open={duplicateOpen}
        onClose={() => setDuplicateOpen(false)}
        title={plan.is_template ? "Usar modelo para um aluno" : "Duplicar ficha"}
        description="Copia todas as sessões e exercícios. A cópia é criada inativa para você revisar."
      >
        <DuplicateForm plan={plan} students={students} defaultTarget={defaultTarget} />
      </Modal>
    </div>
  );
}

function DuplicateForm({ plan, students, defaultTarget }: { plan: PlanData; students: StudentOption[]; defaultTarget?: string }) {
  const [state, action] = useFormAction(duplicatePlan.bind(null, plan.id));
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Para qual aluno?" htmlFor="target_student_id" error={fe.target_student_id}>
        <Select
          id="target_student_id"
          name="target_student_id"
          defaultValue={fieldValue(state, "target_student_id", defaultTarget === "eu" || students.some((s) => s.id === defaultTarget) ? defaultTarget : "")}
        >
          <option value="" disabled>
            Selecione o aluno
          </option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name}
              {s.id === plan.student?.id ? " (mesmo aluno)" : ""}
              {!s.is_active ? " (inativo)" : ""}
            </option>
          ))}
          <option value="eu">Eu (meus treinos)</option>
          <option value="modelo">Salvar como ficha modelo (sem aluno)</option>
        </Select>
      </Field>
      <Field label="Nome da nova ficha" htmlFor="new_name" error={fe.new_name}>
        <Input id="new_name" name="new_name" defaultValue={fieldValue(state, "new_name", plan.is_template ? plan.name : `${plan.name} (cópia)`)} />
      </Field>
      <SubmitButton size="lg" pendingText="Duplicando..." className="w-full sm:w-auto sm:self-end">
        <Copy /> Duplicar ficha
      </SubmitButton>
    </form>
  );
}
