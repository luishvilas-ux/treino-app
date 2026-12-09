"use client";

import { useActionState } from "react";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { FormMessage } from "./form-message";

/**
 * Formulário simples para ações de um clique (ativar, arquivar, excluir...),
 * com confirmação opcional e exibição do erro retornado pela Server Action.
 */
export function ActionForm({
  action,
  confirm,
  children,
  className,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  confirm?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, initialActionState);
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {(state.error || state.success) && (
        <div className="mt-2 basis-full">
          <FormMessage state={state} />
        </div>
      )}
    </form>
  );
}
