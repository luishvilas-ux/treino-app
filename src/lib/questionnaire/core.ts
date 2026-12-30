import { z } from "zod";

/*
 * Questionários do aluno: anamnese (aluno novo) e "nova ficha" (troca de ciclo).
 * Módulo puro (sem servidor/banco): usado pelo formulário, pelas Server Actions
 * e pelo pedido que o treinador copia para o Claude.
 */

export type QuestionnaireKind = "anamnese" | "nova_ficha";
export type Answers = Record<string, string | string[]>;

export type Question =
  | { id: string; label: string; type: "choice" | "multi"; options: string[]; required?: boolean; hint?: string }
  | { id: string; label: string; type: "yesno"; required?: boolean; hint?: string }
  | { id: string; label: string; type: "text"; required?: boolean; hint?: string; placeholder?: string };

export const KIND_LABEL: Record<QuestionnaireKind, string> = {
  anamnese: "Anamnese (aluno novo)",
  nova_ficha: "Nova ficha",
};

export const KIND_INTRO: Record<QuestionnaireKind, string> = {
  anamnese: "Conte um pouco sobre você para seu treinador montar um treino seguro e do seu jeito. Leva uns 3 minutos.",
  nova_ficha: "Vamos montar seu próximo treino. Responda como foi o último ciclo e o que você quer agora. Leva uns 2 minutos.",
};

const GOALS = ["Ganhar massa muscular", "Emagrecer", "Ganhar força", "Saúde e condicionamento", "Reabilitação", "Esporte específico"];
const DAYS = ["1", "2", "3", "4", "5", "6"];
const MINUTES = ["30", "45", "60", "75", "90"];
const WHERE = ["Academia completa", "Academia básica", "Em casa"];
const SLEEP = ["Menos de 5 h", "5 a 6 h", "7 a 8 h", "Mais de 8 h"];

const common = {
  dias: { id: "dias_semana", label: "Quantos dias por semana você consegue treinar?", type: "choice", options: DAYS, required: true },
  minutos: { id: "minutos", label: "Quanto tempo tem por treino (minutos)?", type: "choice", options: MINUTES, required: true },
  local: { id: "local", label: "Onde vai treinar?", type: "choice", options: WHERE, required: true },
  sono: { id: "sono", label: "Quantas horas você dorme por noite, em média?", type: "choice", options: SLEEP },
  obs: { id: "observacoes", label: "Mais alguma coisa que seu treinador deva saber?", type: "text" },
} satisfies Record<string, Question>;

export const QUESTIONS: Record<QuestionnaireKind, Question[]> = {
  anamnese: [
    { id: "objetivo", label: "Qual é seu objetivo? (pode marcar mais de um)", type: "multi", options: GOALS, required: true },
    { id: "objetivo_detalhe", label: "Com suas palavras: o que quer alcançar e em quanto tempo?", type: "text" },
    {
      id: "experiencia",
      label: "Há quanto tempo treina musculação?",
      type: "choice",
      options: ["Nunca treinei", "Menos de 6 meses", "6 meses a 2 anos", "Mais de 2 anos"],
      required: true,
    },
    common.dias,
    common.minutos,
    common.local,
    { id: "equipamento_casa", label: "Se for em casa: quais equipamentos você tem?", type: "text", placeholder: "Ex.: halteres de 5 e 10 kg, elástico, banco" },
    { id: "lesoes", label: "Tem alguma lesão, dor ou cirurgia (atual ou antiga)?", type: "text", hint: "Ex.: joelho, ombro, coluna. Se não tiver, escreva \"nenhuma\".", required: true },
    { id: "saude", label: "Tem alguma condição de saúde ou usa medicamento contínuo?", type: "text", hint: "Ex.: pressão alta, diabetes, asma. Se não tiver, escreva \"nenhuma\".", required: true },
    { id: "parq_coracao", label: "Algum médico já disse que você tem problema de coração ou só deve se exercitar com supervisão médica?", type: "yesno", required: true },
    { id: "parq_peito", label: "Sente dor no peito, tontura ou falta de ar fora do normal ao fazer esforço?", type: "yesno", required: true },
    common.sono,
    { id: "gosta", label: "Exercícios ou tipos de treino de que você gosta", type: "text" },
    { id: "evita", label: "Exercícios que você não gosta ou não quer fazer", type: "text" },
    common.obs,
  ],
  nova_ficha: [
    { id: "como_foi", label: "Como foi o seu último ciclo de treino?", type: "choice", options: ["Ótimo", "Bom", "Regular", "Ruim"], required: true },
    { id: "objetivo", label: "Qual é seu objetivo agora? (pode marcar mais de um)", type: "multi", options: GOALS, required: true },
    common.dias,
    common.minutos,
    common.local,
    { id: "dores", label: "Sentiu alguma dor, desconforto ou teve lesão nova?", type: "text", hint: "Diga onde e em qual exercício. Se não, escreva \"nenhuma\".", required: true },
    { id: "saude", label: "Mudou algo na sua saúde ou nos medicamentos?", type: "text", hint: "Se não, escreva \"nada\".", required: true },
    { id: "manter", label: "Exercícios que você quer manter", type: "text" },
    { id: "trocar", label: "Exercícios que você quer trocar ou não aguenta mais", type: "text" },
    { id: "foco", label: "Algum músculo ou área que quer dar mais ênfase?", type: "text", placeholder: "Ex.: glúteos, costas, braços" },
    common.sono,
    common.obs,
  ],
};

export function isKind(v: unknown): v is QuestionnaireKind {
  return v === "anamnese" || v === "nova_ficha";
}

export const answersSchema = z.record(z.string().max(60), z.union([z.string().max(2000), z.array(z.string().max(120)).max(20)]));

/** Mantém só perguntas conhecidas, com as opções válidas, e tira espaços. */
export function normalizeAnswers(kind: QuestionnaireKind, raw: Answers): Answers {
  const out: Answers = {};
  for (const q of QUESTIONS[kind]) {
    const v = raw[q.id];
    if (v === undefined) continue;
    if (q.type === "text") {
      const t = (Array.isArray(v) ? v.join(", ") : v).trim();
      if (t) out[q.id] = t;
    } else if (q.type === "multi") {
      const list = (Array.isArray(v) ? v : [v]).filter((o) => q.options.includes(o));
      if (list.length) out[q.id] = [...new Set(list)];
    } else {
      const s = Array.isArray(v) ? v[0] : v;
      const valid = q.type === "yesno" ? ["Sim", "Não"] : q.options;
      if (valid.includes(s)) out[q.id] = s;
    }
  }
  return out;
}

/** Rótulos das perguntas obrigatórias que ficaram sem resposta. */
export function missingRequired(kind: QuestionnaireKind, answers: Answers) {
  return QUESTIONS[kind].filter((q) => q.required && !answers[q.id]).map((q) => q.label);
}

/** Respostas do PAR-Q com "Sim": o treinador deve pedir liberação médica antes de treinar. */
export function healthAlerts(kind: QuestionnaireKind, answers: Answers) {
  return QUESTIONS[kind].filter((q) => q.id.startsWith("parq_") && answers[q.id] === "Sim").map((q) => q.label);
}

export function formatAnswer(v: string | string[] | undefined) {
  if (v === undefined) return "";
  return Array.isArray(v) ? v.join(", ") : v;
}

/** Texto das respostas para o pedido ao Claude (sem nome, e-mail ou telefone). */
export function answersToText(kind: QuestionnaireKind, answers: Answers) {
  const lines: string[] = [];
  for (const q of QUESTIONS[kind]) {
    const v = formatAnswer(answers[q.id]);
    if (v) lines.push(`- ${q.label} ${v}`);
  }
  return lines.join("\n");
}
