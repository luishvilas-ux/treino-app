"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signUp } from "@/app/auth/actions";
import { fieldValue } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";

export function SignUpForm() {
  const params = useSearchParams();
  const [state, action] = useFormAction(signUp);
  const e = state.fieldErrors ?? {};
  if (state.success) return <FormMessage state={state} />;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      <FormMessage state={state} />
      <Field label="Seu nome" htmlFor="name" error={e.name}>
        <Input id="name" name="name" autoComplete="name" defaultValue={fieldValue(state, "name")} required />
      </Field>
      <Field label="E-mail" htmlFor="email" error={e.email}>
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" defaultValue={fieldValue(state, "email")} required />
      </Field>
      <Field label="Senha" htmlFor="password" error={e.password} hint="Mínimo de 8 caracteres, com letras e números.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Field label="Confirme a senha" htmlFor="confirm" error={e.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <label className="flex items-start gap-2 text-sm text-zinc-600">
        <input type="checkbox" name="consent" className="mt-0.5 size-4 accent-brand-600" required />
        <span>
          Concordo que meus dados sejam usados apenas para o funcionamento do app da minha família (LGPD). Posso exportá-los ou excluí-los quando quiser.
        </span>
      </label>
      {e.consent && <p className="-mt-2 text-sm text-red-600">{e.consent}</p>}
      <SubmitButton size="lg" className="w-full" pendingText="Criando...">Criar conta</SubmitButton>
      <Link href="/login" className="text-center text-sm text-zinc-600 hover:text-brand-700">Já tenho conta</Link>
    </form>
  );
}
