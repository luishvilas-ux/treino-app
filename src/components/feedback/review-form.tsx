"use client";

import { Lock } from "lucide-react";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { Field, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";

type Review = {
  technical_notes: string | null;
  cycle_analysis: string | null;
  recommendations: string | null;
  status: string;
} | null;

/** Campos internos do professor. Nunca exibidos ao aluno (tabela separada, sem acesso do aluno no banco). */
export function ReviewForm({
  action,
  review,
  analyzedAt,
  analyzedBy,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  review: Review;
  analyzedAt: string | null;
  analyzedBy: string | null;
}) {
  const [state, formAction] = useFormAction(action);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <p className="flex items-center gap-1.5 rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs text-zinc-600">
        <Lock className="size-3.5" /> Visível só para você. O aluno nunca vê estes campos.
      </p>
      <Field label="Observações técnicas" htmlFor="technical_notes" error={fe.technical_notes}>
        <Textarea id="technical_notes" name="technical_notes" rows={3} maxLength={3000} defaultValue={fieldValue(state, "technical_notes", review?.technical_notes)} />
      </Field>
      <Field label="Análise do ciclo" htmlFor="cycle_analysis" error={fe.cycle_analysis}>
        <Textarea id="cycle_analysis" name="cycle_analysis" rows={3} maxLength={3000} defaultValue={fieldValue(state, "cycle_analysis", review?.cycle_analysis)} />
      </Field>
      <Field label="Recomendações para o próximo ciclo" htmlFor="recommendations" error={fe.recommendations}>
        <Textarea id="recommendations" name="recommendations" rows={3} maxLength={3000} defaultValue={fieldValue(state, "recommendations", review?.recommendations)} />
      </Field>
      <Field
        label="Status da análise"
        htmlFor="status"
        error={fe.status}
        hint="“Concluída” encerra a edição pelo aluno. Voltar para “Em andamento” libera de novo."
      >
        <Select id="status" name="status" defaultValue={fieldValue(state, "status", review?.status ?? "in_progress")}>
          <option value="pending">Pendente</option>
          <option value="in_progress">Em andamento</option>
          <option value="done">Concluída</option>
        </Select>
      </Field>
      {(analyzedAt || analyzedBy) && (
        <dl className="grid grid-cols-2 gap-2 text-xs text-zinc-500">
          <div>
            <dt>Data da análise</dt>
            <dd className="font-medium text-zinc-800">{analyzedAt ?? "—"}</dd>
          </div>
          <div>
            <dt>Profissional responsável</dt>
            <dd className="font-medium text-zinc-800">{analyzedBy ?? "—"}</dd>
          </div>
        </dl>
      )}
      <FormMessage state={state} />
      <SubmitButton>Salvar análise</SubmitButton>
    </form>
  );
}
