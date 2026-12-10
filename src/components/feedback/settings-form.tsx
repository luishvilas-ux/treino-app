"use client";

import type { ActionState } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { QUESTIONS, type FeedbackSettings } from "@/lib/feedback/core";

const REMINDER_OPTIONS = [14, 7, 5, 3, 2, 1];

export function FeedbackSettingsForm({
  action,
  settings,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  settings: FeedbackSettings;
}) {
  const [state, formAction] = useFormAction(action);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4 p-4">
        <Toggle
          name="feedback_enabled"
          defaultChecked={settings.feedback_enabled}
          label="Liberar o formulário automaticamente"
          hint="Desligado: o aluno só responde quando você pedir."
        />
        <Field
          label="Antecedência (dias antes do término da ficha)"
          htmlFor="feedback_lead_days"
          error={fe.feedback_lead_days}
          hint="Padrão: 7 dias."
        >
          <Input
            id="feedback_lead_days"
            name="feedback_lead_days"
            type="number"
            inputMode="numeric"
            min={0}
            max={60}
            defaultValue={settings.feedback_lead_days}
            className="w-28"
          />
        </Field>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <Toggle
          name="notifications_enabled"
          defaultChecked={settings.notifications_enabled}
          label="Avisos e lembretes"
          hint="Aviso ao aluno quando o formulário abre, lembretes se não respondeu, e avisos para você no envio e no fim do ciclo."
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Lembrar o aluno (se ainda não respondeu)</legend>
          <div className="flex flex-wrap gap-2">
            {REMINDER_OPTIONS.map((d) => (
              <label key={d} className="flex items-center gap-1.5 rounded-full border border-zinc-300 px-3 py-1.5 text-sm has-checked:border-brand-600 has-checked:bg-brand-50">
                <input type="checkbox" name="reminder_days" value={d} defaultChecked={settings.reminder_days.includes(d)} className="accent-brand-600" />
                {d === 1 ? "1 dia antes" : `${d} dias antes`}
              </label>
            ))}
          </div>
          <p className="text-xs text-zinc-500">Lembretes maiores que a antecedência são ignorados. Cada aviso é enviado uma única vez.</p>
        </fieldset>
      </Card>

      <Card className="flex flex-col gap-2 p-4">
        <p className="text-sm font-medium">Perguntas obrigatórias</p>
        <p className="text-xs text-zinc-500">As demais continuam no formulário como opcionais.</p>
        <div className="mt-1 grid gap-2 sm:grid-cols-2">
          {QUESTIONS.map((q) => (
            <label key={q.key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="required_questions"
                value={q.key}
                defaultChecked={settings.required_questions.includes(q.key)}
                className="size-4 accent-brand-600"
              />
              {q.label}
            </label>
          ))}
        </div>
      </Card>

      <FormMessage state={state} />
      <SubmitButton className="self-start">Salvar configurações</SubmitButton>
    </form>
  );
}

function Toggle({ name, label, hint, defaultChecked }: { name: string; label: string; hint: string; defaultChecked: boolean }) {
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-1 size-5 accent-brand-600" />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-zinc-500">{hint}</span>
      </span>
    </label>
  );
}
