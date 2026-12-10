"use client";

import { renameFamily, updateFamilySettings } from "@/app/family/actions";
import { useFormAction } from "@/lib/use-form-action";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";

const ALERTS: Array<[string, string]> = [
  ["bill", "Contas a pagar"], ["invoice", "Faturas de cartão"], ["vehicle_maintenance", "Manutenção de veículos"],
  ["vehicle_document", "Documentos de veículos"], ["event", "Compromissos"], ["warranty", "Garantias"],
  ["document", "Documentos"], ["goal", "Metas"], ["task", "Tarefas"],
];

export function FamilyNameForm({ name }: { name: string }) {
  const [state, action] = useFormAction(renameFamily);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex gap-2"><Input name="name" defaultValue={name} aria-label="Nome da família" /><SubmitButton variant="outline">Salvar</SubmitButton></div>
      <FormMessage state={state} />
    </form>
  );
}

export function AlertsForm({ days }: { days: Record<string, number> }) {
  const [state, action] = useFormAction(updateFamilySettings);
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormMessage state={state} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {ALERTS.map(([k, l]) => (
          <Field key={k} label={l} htmlFor={`alert_${k}`} hint="dias antes">
            <Input id={`alert_${k}`} name={`alert_${k}`} type="number" min={0} max={90} defaultValue={days[k] ?? 0} />
          </Field>
        ))}
      </div>
      <div><SubmitButton variant="outline">Salvar alertas</SubmitButton></div>
    </form>
  );
}
