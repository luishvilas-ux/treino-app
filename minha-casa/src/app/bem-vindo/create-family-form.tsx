"use client";

import { createFamily } from "@/app/family/actions";
import { fieldValue } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";

export function CreateFamilyForm({ defaultName }: { defaultName: string }) {
  const [state, action] = useFormAction(createFamily);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Nome da família" htmlFor="family" error={state.fieldErrors?.family}>
        <Input id="family" name="family" placeholder="Ex.: Casa da Bia" defaultValue={fieldValue(state, "family")} required />
      </Field>
      <Field label="Como você quer ser chamado(a)" htmlFor="name" error={state.fieldErrors?.name}>
        <Input id="name" name="name" defaultValue={fieldValue(state, "name", defaultName)} required />
      </Field>
      <SubmitButton size="lg" className="w-full" pendingText="Criando...">Criar família</SubmitButton>
      <p className="text-xs text-zinc-500">Criaremos categorias de receitas e despesas prontas para usar. Você pode editá-las depois.</p>
    </form>
  );
}
