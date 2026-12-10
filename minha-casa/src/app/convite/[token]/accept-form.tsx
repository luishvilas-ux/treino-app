"use client";

import { acceptInvitation } from "@/app/family/actions";
import { useFormAction } from "@/lib/use-form-action";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";

export function AcceptForm({ token, email, invitedEmail }: { token: string; email: string; invitedEmail: string }) {
  const [state, action] = useFormAction(acceptInvitation);
  const mismatch = email.toLowerCase() !== invitedEmail.toLowerCase();
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <FormMessage state={state} />
      {mismatch && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Você está logado(a) como <b>{email}</b>, mas o convite é para <b>{invitedEmail}</b>. Saia e entre com o e-mail convidado.
        </p>
      )}
      <SubmitButton size="lg" className="w-full" pendingText="Entrando na família..." disabled={mismatch}>Aceitar convite</SubmitButton>
    </form>
  );
}
