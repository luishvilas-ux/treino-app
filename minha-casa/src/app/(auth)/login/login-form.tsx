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
  todos: { success: "Você saiu de todos os aparelhos." },
};

export function LoginForm() {
  const params = useSearchParams();
  const [state, action] = useFormAction(signIn);
  const next = params.get("next") ?? "";
  const queryMessage = QUERY_MESSAGES[params.get("erro") ?? params.get("saida") ?? ""];

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state.error || state.success ? state : queryMessage} />
      <Field label="E-mail" htmlFor="email" error={state.fieldErrors?.email}>
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" placeholder="voce@exemplo.com"
          defaultValue={fieldValue(state, "email")} aria-invalid={Boolean(state.fieldErrors?.email)} required />
      </Field>
      <Field label="Senha" htmlFor="password" error={state.fieldErrors?.password}>
        <Input id="password" name="password" type="password" autoComplete="current-password" aria-invalid={Boolean(state.fieldErrors?.password)} required />
      </Field>
      <SubmitButton size="lg" className="mt-2 w-full" pendingText="Entrando...">Entrar</SubmitButton>
      <div className="flex justify-between text-sm">
        <Link href="/esqueci-senha" className="text-zinc-600 hover:text-brand-700">Esqueci minha senha</Link>
        <Link href={next ? `/cadastro?next=${encodeURIComponent(next)}` : "/cadastro"} className="font-medium text-brand-700 hover:underline">Criar conta</Link>
      </div>
    </form>
  );
}
