"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "@/app/auth/actions";
import { fieldValue } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";

const QUERY_MESSAGES: Record<string, { error?: string; success?: string }> = {
  link: { error: "O link expirou ou já foi usado. Solicite um novo." },
  inativo: { error: "Este acesso está desativado." },
};

export function LoginForm() {
  const params = useSearchParams();
  const [state, action] = useFormAction(signIn);
  const queryMessage = QUERY_MESSAGES[params.get("erro") ?? ""];

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      <FormMessage state={state.error || state.success ? state : queryMessage} />

      <Field label="E-mail" htmlFor="email" error={state.fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="voce@exemplo.com"
          defaultValue={fieldValue(state, "email")}
          aria-invalid={Boolean(state.fieldErrors?.email)}
          required
        />
      </Field>

      <Field label="Senha" htmlFor="password" error={state.fieldErrors?.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={Boolean(state.fieldErrors?.password)}
          required
        />
      </Field>

      <SubmitButton size="lg" className="mt-2 w-full" pendingText="Entrando...">
        Entrar
      </SubmitButton>

      <Link href="/esqueci-senha" className="text-center text-sm text-zinc-600 hover:text-brand-700">
        Esqueci minha senha
      </Link>
    </form>
  );
}
