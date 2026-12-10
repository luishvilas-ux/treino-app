import type { ZodError } from "zod";

/** Estado retornado pelas Server Actions usadas com useActionState. */
export type ActionState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  success?: string;
  /** Valores enviados, devolvidos ao formulário quando há erro (ver useFormAction). */
  values?: Record<string, string>;
};

export const initialActionState: ActionState = {};


export function zodToState(error: ZodError): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { error: "Confira os campos destacados.", fieldErrors };
}

/** Traduz erros comuns do Postgres/Supabase para mensagens amigáveis. */
export function dbErrorMessage(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return "Erro inesperado.";
  switch (error.code) {
    case "23505":
      return "Já existe um registro com esses dados.";
    case "23503":
      return "Este item está em uso e não pode ser removido.";
    case "23514":
      return error.message?.includes("violates check constraint")
        ? "Algum valor está fora do permitido."
        : (error.message ?? "Valor inválido.");
    case "42501":
      return error.message && !error.message.includes("row-level security")
        ? error.message
        : "Você não tem permissão para esta ação.";
    case "PGRST116":
      return "Registro não encontrado.";
    case "P0001":
    case "P0002":
      return error.message ?? "Operação não permitida.";
    default:
      return error.message ?? "Erro inesperado.";
  }
}

/**
 * Valor inicial de um campo: após um erro, o que o usuário digitou; senão,
 * o valor salvo (fallback).
 */
export function fieldValue(state: ActionState, name: string, fallback?: string | number | null) {
  if (state.values) return state.values[name] ?? "";
  return fallback === null || fallback === undefined ? "" : String(fallback);
}

/** Erro do Supabase/PostgREST quando uma coluna ainda não existe no banco. */
export function isMissingColumn(error: { code?: string } | null | undefined) {
  return error?.code === "PGRST204" || error?.code === "42703";
}
