"use client";

import Link from "next/link";
import { requestPasswordReset } from "@/app/auth/actions";
import { fieldValue } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";

export function ForgotForm() {
  const [state, action] = useFormAction(requestPasswordReset);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="E-mail" htmlFor="email" error={state.fieldErrors?.email}>
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={fieldValue(state, "email")} />
      </Field>
      <SubmitButton size="lg" className="w-full" pendingText="Enviando...">
        Enviar link
      </SubmitButton>
      <Link href="/login" className="text-center text-sm text-zinc-600 hover:text-brand-700">
        Voltar para o login
      </Link>
    </form>
  );
}
