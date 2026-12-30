import { z } from "zod";
import { MUSCLE_GROUPS } from "@/lib/utils";
import { TECHNIQUE_CODES } from "@/lib/techniques";

/*
 * Formato da ficha criada fora do app (no Claude) e colada aqui para revisão.
 * Usa o NOME do exercício (e não códigos), então funciona com qualquer biblioteca.
 */

const num = z.coerce.number().finite();

const ImportedExercise = z.object({
  name: z.string().trim().min(1, "exercício sem nome"),
  muscle_group: z.string().nullish(),
  sets: num,
  reps_min: num,
  reps_max: num.nullish(),
  rest_seconds: num.default(60),
  technique: z.enum(TECHNIQUE_CODES).nullish(),
  notes: z.string().nullish(),
});

export const ImportedPlan = z.object({
  plan_name: z.string().default(""),
  description: z.string().default(""),
  sessions: z
    .array(
      z.object({
        name: z.string().default(""),
        description: z.string().default(""),
        exercises: z.array(ImportedExercise).min(1, "sessão sem exercícios"),
      }),
    )
    .min(1, "nenhuma sessão encontrada")
    .max(7, "no máximo 7 sessões"),
});

export type ImportedPlan = z.infer<typeof ImportedPlan>;

/** Extrai o JSON de um texto colado (aceita blocos ```json e texto antes/depois). */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("Não encontrei nenhuma ficha no texto colado.");
  return JSON.parse(text.slice(start, end + 1));
}

const GROUPS = new Map(MUSCLE_GROUPS.map((g) => [g.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(), g]));

export function toMuscleGroup(raw: string | null | undefined) {
  const key = (raw ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  return (GROUPS.get(key) ?? "Corpo inteiro") as (typeof MUSCLE_GROUPS)[number];
}

/** Exemplo do formato, mostrado no pedido que o treinador copia para o Claude. */
export const IMPORT_EXAMPLE = `{
  "plan_name": "Hipertrofia ABC - 12 semanas",
  "description": "Aquecimento de 5-10 min. Progrida a carga quando completar o topo das repetições.",
  "sessions": [
    {
      "name": "Treino A",
      "description": "Peito, ombros e tríceps",
      "exercises": [
        {
          "name": "Supino reto com barra",
          "muscle_group": "Peito",
          "sets": 4,
          "reps_min": 8,
          "reps_max": 12,
          "rest_seconds": 90,
          "technique": null,
          "notes": "Descida controlada de 2-3 segundos"
        }
      ]
    }
  ]
}`;
