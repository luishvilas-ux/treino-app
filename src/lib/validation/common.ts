import { z } from "zod";

/** Texto opcional: "" vira null. */
export const optionalText = (max: number, label = "Texto") =>
  z
    .string()
    .trim()
    .max(max, `${label} muito longo (máx. ${max} caracteres).`)
    .optional()
    .transform((v) => (v ? v : null));

/** Data opcional no formato do <input type="date"> (AAAA-MM-DD). */
export const optionalDate = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.")
  .transform((v) => (v ? v : null));

/** Número opcional (aceita vírgula decimal). "" vira null. */
export const optionalNumber = (opts: { min?: number; max?: number; int?: boolean; label: string }) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = Number(v.replace(",", "."));
      if (Number.isNaN(n)) {
        ctx.addIssue({ code: "custom", message: `${opts.label}: informe um número.` });
        return z.NEVER;
      }
      if (opts.int && !Number.isInteger(n)) {
        ctx.addIssue({ code: "custom", message: `${opts.label}: informe um número inteiro.` });
        return z.NEVER;
      }
      if (opts.min !== undefined && n < opts.min) {
        ctx.addIssue({ code: "custom", message: `${opts.label}: mínimo ${opts.min}.` });
        return z.NEVER;
      }
      if (opts.max !== undefined && n > opts.max) {
        ctx.addIssue({ code: "custom", message: `${opts.label}: máximo ${opts.max}.` });
        return z.NEVER;
      }
      return n;
    });

/** Número obrigatório. */
export const requiredNumber = (opts: { min?: number; max?: number; int?: boolean; label: string }) =>
  optionalNumber(opts).refine((v) => v !== null, `${opts.label}: obrigatório.`).transform((v) => v as number);

export const uuid = z.string().uuid("Identificador inválido.");

/** Lê os campos de um FormData como objeto de strings. */
export function formToObject(formData: FormData, keys: readonly string[]) {
  return Object.fromEntries(keys.map((k) => [k, (formData.get(k) as string | null) ?? undefined]));
}
