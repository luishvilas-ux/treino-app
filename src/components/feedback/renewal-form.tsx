"use client";

import { useActionState } from "react";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";

/** Escolher a nova ficha e concluir a renovação (vincula o feedback ao novo ciclo). */
export function RenewalForm({
  action,
  plans,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  plans: { id: string; name: string }[];
}) {
  const [state, formAction] = useActionState(action, initialActionState);
  if (!plans.length) return null;
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <label htmlFor="new_plan_id" className="text-sm font-medium">
        Já montou a nova ficha?
      </label>
      <Select id="new_plan_id" name="new_plan_id" defaultValue={plans[0].id}>
        {plans.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      <SubmitButton variant="outline">Concluir renovação</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
