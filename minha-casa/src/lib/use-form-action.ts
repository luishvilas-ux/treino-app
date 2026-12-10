"use client";

import { useActionState } from "react";
import { initialActionState, type ActionState } from "@/lib/action-state";

/** Campos que nunca voltam para o HTML (senhas). */
const SENSITIVE = /password|senha|confirm/i;

/**
 * useActionState + duas conveniências:
 *  - Em caso de erro, devolve os valores digitados em `state.values`. O React 19
 *    limpa o formulário após cada envio; com `fieldValue(state, ...)` nos
 *    defaultValue, o usuário não perde o que digitou.
 *  - `onSuccess` é chamado quando a ação retorna `success` (ex.: fechar modal).
 */
export function useFormAction(
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>,
  onSuccess?: (state: ActionState) => void,
) {
  return useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result.error) {
      const values: Record<string, string> = {};
      formData.forEach((value, key) => {
        if (typeof value === "string" && !SENSITIVE.test(key) && !key.startsWith("$")) values[key] = value;
      });
      return { ...result, values };
    }
    if (result.success) onSuccess?.(result);
    return result;
  }, initialActionState);
}
