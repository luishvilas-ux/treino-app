import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MUSCLE_GROUPS } from "@/lib/utils";
import { TECHNIQUE_CODES, TECHNIQUES } from "@/lib/techniques";

/*
 * Geração de fichas por IA (Claude). A IA devolve um JSON estruturado; quem
 * grava no banco é a Server Action, depois de validar e ajustar os números.
 *
 * Privacidade: enviamos só o objetivo, observações/restrições e a idade do
 * aluno — nunca nome, e-mail ou telefone.
 */

export const AI_MODEL = "claude-opus-5-5";

/** Atalhos do painel da Anthropic (créditos e chaves) e da Vercel. */
export const AI_LINKS = {
  billing: "https://console.anthropic.com/settings/billing",
  keys: "https://console.anthropic.com/settings/keys",
  vercel: "https://vercel.com/dashboard",
} as const;

export function isAiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const GeneratedExercise = z.object({
  library_ref: z
    .string()
    .nullable()
    .describe('Código do exercício da biblioteca (ex.: "E12"), ou null se for um exercício novo.'),
  new_exercise_name: z.string().nullable().describe("Nome do exercício novo (só quando library_ref é null)."),
  new_exercise_muscle_group: z.enum(MUSCLE_GROUPS).nullable().describe("Grupo muscular do exercício novo."),
  sets: z.number(),
  reps_min: z.number(),
  reps_max: z.number().nullable().describe("null quando o número de repetições é fixo."),
  rest_seconds: z.number(),
  technique: z
    .enum(TECHNIQUE_CODES)
    .nullable()
    .describe("Técnica de treinamento deste exercício, ou null para série tradicional (o mais comum)."),
  notes: z.string().nullable().describe("Observação curta (cadência, técnica, cuidado). null se não houver."),
});

const GeneratedPlan = z.object({
  plan_name: z.string(),
  description: z.string().describe("Orientações gerais da ficha: aquecimento, progressão de carga, cuidados."),
  sessions: z.array(
    z.object({
      name: z.string().describe('Ex.: "Treino A"'),
      description: z.string().describe('Foco da sessão, ex.: "Peito, ombros e tríceps"'),
      exercises: z.array(GeneratedExercise),
    }),
  ),
});

export type GeneratedPlan = z.infer<typeof GeneratedPlan>;

export type PlanRequest = {
  sessions: number;
  level: string;
  minutes: number;
  equipment: string;
  focus: string | null;
  instructions: string | null;
  allowNewExercises: boolean;
  student: { goal: string | null; notes: string | null; age: number | null };
  library: { ref: string; name: string; muscle_group: string }[];
};

const SYSTEM = `Você é um personal trainer experiente que prescreve treinos de musculação seguros e eficazes, baseados em evidências.
Você está ajudando outro treinador a montar um rascunho de ficha para um aluno; ele vai revisar tudo antes de liberar.

Regras:
- Escreva tudo em português do Brasil.
- Respeite SEMPRE as restrições e observações de saúde do aluno: evite ou adapte exercícios que possam agravá-las e explique a adaptação em "notes".
- Monte sessões equilibradas, com exercícios multiarticulares antes dos isolados, volume compatível com o nível e com o tempo disponível.
- Prefira exercícios da biblioteca do treinador, referenciando o código (ex.: "E3") em library_ref.
- Séries entre 1 e 10, repetições entre 1 e 50, descanso entre 0 e 300 segundos.
- Nomeie as sessões "Treino A", "Treino B", etc.
- Não sugira carga em kg: o treinador define depois.
- Técnicas ("technique") são opcionais: use só quando fizer sentido para o objetivo e o nível (raramente para iniciantes). Códigos:
${TECHNIQUE_CODES.map((c) => `  - ${c}: ${TECHNIQUES[c].label} — ${TECHNIQUES[c].hint}`).join("\n")}
- biset/triset/serie_gigante vão SÓ no primeiro exercício do grupo; os 1/2/3 exercícios seguintes da lista entram no grupo automaticamente (deixe technique null neles). O descanso do grupo é o do último exercício.`;

function buildPrompt(req: PlanRequest) {
  const lines = [
    `Monte uma ficha com exatamente ${req.sessions} ${req.sessions === 1 ? "sessão" : "sessões"} (dias de treino diferentes).`,
    "",
    "## Aluno",
    `- Objetivo: ${req.student.goal || "não informado"}`,
    `- Idade: ${req.student.age ?? "não informada"}`,
    `- Observações / restrições: ${req.student.notes || "nenhuma"}`,
    "",
    "## Parâmetros",
    `- Nível: ${req.level}`,
    `- Tempo por sessão: cerca de ${req.minutes} minutos`,
    `- Equipamentos: ${req.equipment}`,
  ];
  if (req.focus) lines.push(`- Foco pedido pelo treinador: ${req.focus}`);
  if (req.instructions) lines.push("", "## Instruções do treinador", req.instructions);

  lines.push("", "## Biblioteca de exercícios do treinador");
  if (req.library.length) {
    for (const e of req.library) lines.push(`${e.ref} | ${e.name} | ${e.muscle_group}`);
  } else {
    lines.push("(vazia)");
  }
  lines.push(
    "",
    req.allowNewExercises
      ? "Se faltar algum exercício importante na biblioteca, você pode incluir exercícios novos (library_ref null, com nome e grupo muscular). Use nomes comuns em academias brasileiras."
      : "Use SOMENTE exercícios da biblioteca (library_ref sempre preenchido; new_exercise_name null).",
  );
  return lines.join("\n");
}

export class AiPlanError extends Error {}

export async function generatePlan(req: PlanRequest): Promise<GeneratedPlan> {
  const client = new Anthropic();
  try {
    const response = await client.beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      messages: [{ role: "user", content: buildPrompt(req) }],
      output_config: { effort: "medium", format: betaZodOutputFormat(GeneratedPlan) },
      // Se o modelo recusar por engano, a API tenta outro modelo automaticamente.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });

    if (response.stop_reason === "refusal") {
      throw new AiPlanError("A IA não conseguiu montar esta ficha. Tente reformular as instruções.");
    }
    if (response.stop_reason === "max_tokens") {
      throw new AiPlanError("A ficha ficou grande demais. Peça menos sessões ou menos exercícios.");
    }
    if (!response.parsed_output) {
      throw new AiPlanError("A IA respondeu num formato inesperado. Tente de novo.");
    }
    return response.parsed_output;
  } catch (error) {
    if (error instanceof AiPlanError) throw error;
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new AiPlanError("A chave da IA (ANTHROPIC_API_KEY) é inválida ou não tem permissão. Confira na Vercel.");
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new AiPlanError("Muitas solicitações à IA agora. Aguarde um minuto e tente de novo.");
    }
    if (error instanceof Anthropic.BadRequestError) {
      console.error("[ia] requisição recusada:", error.message);
      const credit = /credit|balance/i.test(error.message);
      throw new AiPlanError(
        credit
          ? "Sua conta da IA está sem créditos. Adicione créditos no console da Anthropic."
          : "A IA recusou o pedido. Tente de novo em instantes.",
      );
    }
    if (error instanceof Anthropic.APIConnectionError) {
      throw new AiPlanError("Não foi possível falar com a IA (conexão). Tente de novo.");
    }
    if (error instanceof Anthropic.APIError) {
      console.error("[ia] erro da API:", error.status, error.message);
      throw new AiPlanError("A IA está indisponível no momento. Tente de novo em alguns minutos.");
    }
    throw error;
  }
}
