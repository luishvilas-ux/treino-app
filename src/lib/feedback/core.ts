/**
 * Feedback e Evolução do Aluno — regras puras (sem banco, sem React).
 *
 * Tudo aqui é determinístico e testável com `node --test` (tests/feedback.test.mjs).
 * Não importe nada com "@/" neste arquivo: o teste carrega este .ts direto no Node.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Opções do formulário (valor gravado → rótulo exibido)
// ---------------------------------------------------------------------------

export const ADHERENCE = [
  { value: "all", label: "Praticamente todos", emoji: "🔥" },
  { value: "most", label: "A maioria", emoji: "💪" },
  { value: "half", label: "Cerca da metade", emoji: "😐" },
  { value: "few", label: "Poucos", emoji: "😕" },
] as const;

export const ADHERENCE_REASONS = [
  { value: "time", label: "Falta de tempo" },
  { value: "too_long", label: "Treinamento muito longo" },
  { value: "too_hard", label: "Dificuldade dos exercícios" },
  { value: "motivation", label: "Falta de motivação" },
  { value: "pain", label: "Dor ou desconforto" },
  { value: "personal", label: "Problemas pessoais" },
  { value: "other", label: "Outros" },
] as const;

export const INTENSITY = [
  { value: "very_light", label: "Muito leve", emoji: "🪶" },
  { value: "light", label: "Leve", emoji: "🙂" },
  { value: "right", label: "Na medida certa", emoji: "👌" },
  { value: "hard", label: "Difícil", emoji: "😤" },
  { value: "too_hard", label: "Excessivamente difícil", emoji: "🥵" },
] as const;

export const PROGRESS = [
  { value: "a_lot", label: "Muita", emoji: "🚀" },
  { value: "moderate", label: "Moderada", emoji: "📈" },
  { value: "little", label: "Pouca", emoji: "🐢" },
  { value: "none", label: "Nenhuma", emoji: "➖" },
] as const;

export const PROGRESS_AREAS = [
  { value: "strength", label: "Força" },
  { value: "muscle", label: "Massa muscular" },
  { value: "weight_loss", label: "Emagrecimento" },
  { value: "conditioning", label: "Condicionamento" },
  { value: "energy", label: "Disposição" },
  { value: "mobility", label: "Mobilidade" },
  { value: "sport", label: "Desempenho esportivo" },
] as const;

export const PAIN_REGIONS = [
  { value: "neck", label: "Pescoço" },
  { value: "shoulders", label: "Ombros" },
  { value: "upper_back", label: "Costas (parte alta)" },
  { value: "lower_back", label: "Lombar" },
  { value: "elbows", label: "Cotovelos" },
  { value: "wrists", label: "Punhos / mãos" },
  { value: "hips", label: "Quadril" },
  { value: "knees", label: "Joelhos" },
  { value: "ankles", label: "Tornozelos / pés" },
  { value: "other", label: "Outra região" },
] as const;

export const GOALS = [
  { value: "hypertrophy", label: "Hipertrofia" },
  { value: "weight_loss", label: "Emagrecimento" },
  { value: "strength", label: "Ganho de força" },
  { value: "conditioning", label: "Condicionamento físico" },
  { value: "definition", label: "Definição muscular" },
  { value: "mobility", label: "Mobilidade" },
  { value: "sport", label: "Desempenho esportivo" },
  { value: "maintenance", label: "Manutenção dos resultados" },
  { value: "variety", label: "Maior variedade de exercícios" },
  { value: "shorter", label: "Treinamentos mais curtos" },
  { value: "other", label: "Outros" },
] as const;

export const PRIORITY_MUSCLES = [
  { value: "chest", label: "Peito" },
  { value: "back", label: "Costas" },
  { value: "shoulders", label: "Ombros" },
  { value: "arms", label: "Braços" },
  { value: "abs", label: "Abdômen" },
  { value: "glutes", label: "Glúteos" },
  { value: "quads", label: "Quadríceps" },
  { value: "hamstrings", label: "Posteriores de coxa" },
  { value: "calves", label: "Panturrilha" },
] as const;

export const SESSION_TIME = [
  { value: "30", label: "Até 30 min" },
  { value: "45", label: "Até 45 min" },
  { value: "60", label: "Até 60 min" },
  { value: "90", label: "Até 90 min" },
  { value: "other", label: "Outro" },
] as const;

type Opt = { readonly value: string; readonly label: string };
const values = <T extends readonly Opt[]>(list: T) => list.map((o) => o.value) as [T[number]["value"], ...T[number]["value"][]];

/** Rótulo de um valor (ou o próprio valor, se desconhecido). */
export function labelOf(list: readonly Opt[], value: string | null | undefined) {
  if (!value) return "—";
  return list.find((o) => o.value === value)?.label ?? value;
}
export function labelsOf(list: readonly Opt[], vals: readonly string[] | null | undefined) {
  return (vals ?? []).map((v) => labelOf(list, v));
}

// ---------------------------------------------------------------------------
// Perguntas configuráveis (obrigatórias x opcionais)
// ---------------------------------------------------------------------------

export const QUESTIONS = [
  { key: "satisfaction", label: "Satisfação geral" },
  { key: "adherence", label: "Frequência (adesão)" },
  { key: "intensity", label: "Intensidade percebida" },
  { key: "progress", label: "Evolução percebida" },
  { key: "pain", label: "Dor ou desconforto" },
  { key: "goals", label: "Objetivos do próximo ciclo" },
  { key: "availability", label: "Disponibilidade (dias e tempo)" },
  { key: "exercises", label: "Preferências de exercícios" },
  { key: "final_notes", label: "Comentário final" },
] as const;
export type QuestionKey = (typeof QUESTIONS)[number]["key"];
export const QUESTION_KEYS = QUESTIONS.map((q) => q.key) as QuestionKey[];
export const DEFAULT_REQUIRED: QuestionKey[] = ["satisfaction", "adherence", "intensity", "progress", "pain"];

export const DEFAULT_SETTINGS = {
  feedback_enabled: true,
  feedback_lead_days: 7,
  reminder_days: [3, 1],
  notifications_enabled: true,
  required_questions: DEFAULT_REQUIRED as string[],
};
export type FeedbackSettings = typeof DEFAULT_SETTINGS;

/** Junta as configurações gravadas com os padrões (professor que nunca configurou). */
export function resolveSettings(row: Partial<FeedbackSettings> | null | undefined): FeedbackSettings {
  return {
    feedback_enabled: row?.feedback_enabled ?? DEFAULT_SETTINGS.feedback_enabled,
    feedback_lead_days: row?.feedback_lead_days ?? DEFAULT_SETTINGS.feedback_lead_days,
    reminder_days: row?.reminder_days ?? DEFAULT_SETTINGS.reminder_days,
    notifications_enabled: row?.notifications_enabled ?? DEFAULT_SETTINGS.notifications_enabled,
    required_questions: row?.required_questions ?? DEFAULT_SETTINGS.required_questions,
  };
}

// ---------------------------------------------------------------------------
// Respostas (validação no servidor)
// ---------------------------------------------------------------------------

// guid: aceita qualquer id no formato 8-4-4-4-12 (mais tolerante que uuid() ao ler dados gravados).
const ids = z.array(z.guid()).max(60).default([]);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Texto muito longo (máx. ${max} caracteres).`)
    .optional()
    .transform((v) => (v ? v : undefined));

/** Respostas do formulário. Tudo opcional aqui; as obrigatórias são checadas em missingRequired(). */
export const answersSchema = z.object({
  satisfaction: z.number().int().min(1).max(5).optional(),
  adherence: z.enum(values(ADHERENCE)).optional(),
  adherence_reasons: z.array(z.enum(values(ADHERENCE_REASONS))).max(10).default([]),
  adherence_other: text(300),
  intensity: z.enum(values(INTENSITY)).optional(),
  progress: z.enum(values(PROGRESS)).optional(),
  progress_areas: z.array(z.enum(values(PROGRESS_AREAS))).max(10).default([]),
  has_pain: z.boolean().optional(),
  pain_regions: z.array(z.enum(values(PAIN_REGIONS))).max(12).default([]),
  pain_exercise_ids: ids,
  pain_level: z.number().int().min(0).max(10).optional(),
  pain_notes: text(1000),
  goals: z.array(z.enum(values(GOALS))).max(12).default([]),
  goals_other: text(300),
  priority_muscles: z.array(z.enum(values(PRIORITY_MUSCLES))).max(12).default([]),
  days_per_week: z.number().int().min(1).max(7).optional(),
  session_time: z.enum(values(SESSION_TIME)).optional(),
  session_time_other: text(60),
  keep_exercise_ids: ids,
  replace_exercise_ids: ids,
  liked_exercise_ids: ids,
  hard_exercise_ids: ids,
  suggested_exercises: text(1000),
  final_notes: text(2000),
});
export type FeedbackAnswers = z.infer<typeof answersSchema>;
/** Respostas como ficam no banco: + nomes dos exercícios (para o histórico sobreviver à ficha apagada). */
export type StoredAnswers = FeedbackAnswers & { exercise_names?: Record<string, string> };

export const LOW_ADHERENCE = ["half", "few"] as const;
export function isLowAdherence(a: string | null | undefined) {
  return a === "half" || a === "few";
}

/** Remove respostas condicionais que não se aplicam (ex.: detalhes de dor quando respondeu "Não"). */
export function normalizeAnswers(a: FeedbackAnswers): FeedbackAnswers {
  const out = { ...a };
  if (!isLowAdherence(out.adherence)) {
    out.adherence_reasons = [];
    out.adherence_other = undefined;
  }
  if (!out.adherence_reasons.includes("other")) out.adherence_other = undefined;
  if (out.has_pain !== true) {
    out.pain_regions = [];
    out.pain_exercise_ids = [];
    out.pain_level = undefined;
    out.pain_notes = undefined;
  }
  if (!out.goals.includes("other")) out.goals_other = undefined;
  if (out.session_time !== "other") out.session_time_other = undefined;
  return out;
}

/** Perguntas obrigatórias que ficaram sem resposta. */
export function missingRequired(a: FeedbackAnswers, required: readonly string[]): QuestionKey[] {
  const answered: Record<QuestionKey, boolean> = {
    satisfaction: a.satisfaction !== undefined,
    adherence: a.adherence !== undefined,
    intensity: a.intensity !== undefined,
    progress: a.progress !== undefined,
    pain: a.has_pain !== undefined && (a.has_pain === false || a.pain_level !== undefined),
    goals: a.goals.length > 0,
    availability: a.days_per_week !== undefined && a.session_time !== undefined,
    exercises:
      a.keep_exercise_ids.length + a.replace_exercise_ids.length + a.liked_exercise_ids.length + a.hard_exercise_ids.length > 0,
    final_notes: !!a.final_notes,
  };
  return QUESTION_KEYS.filter((k) => required.includes(k) && !answered[k]);
}

/** Colunas-resumo gravadas junto do JSON (indicadores e filtros). */
export function summaryColumns(a: FeedbackAnswers) {
  return {
    satisfaction: a.satisfaction ?? null,
    adherence: a.adherence ?? null,
    intensity: a.intensity ?? null,
    progress: a.progress ?? null,
    has_pain: a.has_pain ?? null,
    pain_level: a.has_pain ? (a.pain_level ?? null) : null,
  };
}

// ---------------------------------------------------------------------------
// Disponibilidade e situação
// ---------------------------------------------------------------------------

const dayNum = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));

/** Dias de `today` até `endDate` (0 = hoje; negativo = já passou). */
export function daysUntil(endDate: string, today: string) {
  return Math.round((dayNum(endDate) - dayNum(today)) / 86_400_000);
}

/** Data (AAAA-MM-DD) N dias antes de `date`. */
export function shiftDate(date: string, days: number) {
  return new Date(dayNum(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * O formulário está liberado para o aluno?
 * - Automático: a partir de (término − antecedência), inclusive depois do término.
 * - Manual: o professor pediu (status "requested") — a qualquer momento.
 */
export function feedbackAvailability(opts: {
  endDate: string | null;
  today: string;
  leadDays: number;
  enabled: boolean;
  status?: string | null;
}) {
  const daysLeft = opts.endDate ? daysUntil(opts.endDate, opts.today) : null;
  const opensOn = opts.endDate ? shiftDate(opts.endDate, -opts.leadDays) : null;
  const requested = opts.status === "requested";
  const byDate = daysLeft !== null && daysLeft <= opts.leadDays;
  const open = requested || (opts.enabled && byDate);
  return { open, daysLeft, opensOn, requested };
}

/** Situação do treino (para o card do aluno). */
export function trainingStatus(daysLeft: number | null) {
  if (daysLeft === null) return { label: "Em andamento", tone: "neutral" } as const;
  if (daysLeft < 0) return { label: "Ciclo encerrado", tone: "neutral" } as const;
  if (daysLeft === 0) return { label: "Termina hoje", tone: "warning" } as const;
  if (daysLeft === 1) return { label: "Termina amanhã", tone: "warning" } as const;
  if (daysLeft <= 7) return { label: `Termina em ${daysLeft} dias`, tone: "warning" } as const;
  return { label: "Em andamento", tone: "success" } as const;
}

/** Situação do feedback, como o ALUNO vê (sem nada da análise interna). */
export function studentFeedbackLabel(status: string | null | undefined) {
  switch (status) {
    case "draft":
      return { label: "Rascunho salvo", tone: "warning" } as const;
    case "submitted":
      return { label: "Enviado", tone: "success" } as const;
    case "analyzed":
    case "used":
      return { label: "Recebido pelo professor", tone: "info" } as const;
    case "closed":
      return { label: "Ciclo encerrado", tone: "neutral" } as const;
    case "requested":
      return { label: "Solicitado pelo professor", tone: "warning" } as const;
    default:
      return { label: "Disponível", tone: "warning" } as const;
  }
}

/** O aluno ainda pode editar? (até o professor concluir a análise ou usar o feedback) */
export function studentCanEdit(status: string | null | undefined) {
  return !status || status === "requested" || status === "draft" || status === "submitted";
}

type Summary = {
  status: string;
  satisfaction?: number | null;
  adherence?: string | null;
  intensity?: string | null;
  has_pain?: boolean | null;
};

/** Ponto crítico: dor relatada, satisfação ≤ 2, adesão "Poucos" ou intensidade excessiva. */
export function isCritical(f: Omit<Summary, "status">) {
  return (
    f.has_pain === true ||
    (f.satisfaction != null && f.satisfaction <= 2) ||
    f.adherence === "few" ||
    f.intensity === "too_hard"
  );
}

export type ColorStatus = "pending" | "received" | "critical" | "analyzed" | "closed";

/**
 * Cor do status na central do professor:
 * Verde = recebido · Amarelo = pendente · Vermelho = dor/ponto crítico · Azul = analisado · Cinza = ciclo encerrado.
 */
export function colorStatus(f: Summary | null | undefined): ColorStatus {
  if (!f || f.status === "requested" || f.status === "draft") return "pending";
  if (f.status === "used" || f.status === "closed") return "closed";
  if (f.status === "analyzed") return "analyzed";
  return isCritical(f) ? "critical" : "received";
}

export const COLOR_STATUS: Record<ColorStatus, { label: string; tone: "success" | "warning" | "danger" | "info" | "neutral" }> = {
  received: { label: "Recebido", tone: "success" },
  pending: { label: "Pendente", tone: "warning" },
  critical: { label: "Ponto crítico", tone: "danger" },
  analyzed: { label: "Analisado", tone: "info" },
  closed: { label: "Ciclo encerrado", tone: "neutral" },
};

// ---------------------------------------------------------------------------
// Lembretes (quais avisos são devidos hoje) — usado pelo cron
// ---------------------------------------------------------------------------

export type DueNotice =
  | { kind: "feedback_open"; to: "student"; key: string }
  | { kind: "feedback_remind"; to: "student"; key: string; days: number }
  | { kind: "feedback_ended"; to: "trainer"; key: string };

/**
 * Avisos devidos HOJE para uma ficha. A deduplicação definitiva é feita pelo banco
 * (app_notifications.dedupe_key único), então rodar duas vezes no dia não repete nada.
 */
export function dueNotices(opts: {
  planId: string;
  endDate: string | null;
  today: string;
  settings: FeedbackSettings;
  feedbackStatus: string | null | undefined;
}): DueNotice[] {
  const { planId, endDate, today, settings } = opts;
  if (!endDate || !settings.feedback_enabled || !settings.notifications_enabled) return [];
  const days = daysUntil(endDate, today);
  const answered = !studentCanEdit(opts.feedbackStatus) || opts.feedbackStatus === "submitted";
  const out: DueNotice[] = [];
  if (!answered) {
    // Abertura: no dia em que libera (ou na primeira execução depois, se o cron falhou), até o término.
    if (days >= 0 && days <= settings.feedback_lead_days) {
      out.push({ kind: "feedback_open", to: "student", key: `feedback_open:${planId}` });
    }
    // Lembretes nos dias configurados (ex.: 3 e 1 dia antes), só se ainda não respondeu.
    const remind = [...settings.reminder_days].filter((d) => d > 0 && d < settings.feedback_lead_days);
    if (remind.includes(days)) {
      out.push({ kind: "feedback_remind", to: "student", key: `feedback_remind:${planId}:${days}`, days });
    }
  }
  // No dia do término: alerta ao professor (se o aluno não respondeu, isso aparece no texto).
  if (days === 0) out.push({ kind: "feedback_ended", to: "trainer", key: `feedback_ended:${planId}` });
  return out;
}

// ---------------------------------------------------------------------------
// Sugestões determinísticas para a próxima ficha (só texto: nada é aplicado sozinho)
// ---------------------------------------------------------------------------

export type Suggestion = { tone: "info" | "warning" | "danger"; text: string };

export function buildSuggestions(
  a: StoredAnswers,
  ctx: { currentSessions?: number | null } = {},
): Suggestion[] {
  const s: Suggestion[] = [];
  const names = (list: string[]) => list.map((id) => a.exercise_names?.[id] ?? "exercício").join(", ");

  if (a.has_pain) {
    const where = labelsOf(PAIN_REGIONS, a.pain_regions).join(", ") || "região não informada";
    const ex = a.pain_exercise_ids.length ? ` Exercícios citados: ${names(a.pain_exercise_ids)}.` : "";
    s.push({
      tone: "danger",
      text: `Relato de dor/desconforto (${where}${a.pain_level != null ? `, intensidade ${a.pain_level}/10` : ""}). Reavalie os exercícios envolvidos antes de prescrever.${ex} Se o desconforto persistir, oriente o aluno a procurar um profissional de saúde.`,
    });
  }
  if (a.satisfaction != null && a.satisfaction <= 2) {
    s.push({ tone: "warning", text: "Satisfação baixa: vale conversar com o aluno antes de montar o próximo ciclo." });
  }
  if (isLowAdherence(a.adherence)) {
    const r = a.adherence_reasons;
    let tip = "Adesão baixa: considere um plano mais fácil de cumprir.";
    if (r.includes("time") || r.includes("too_long")) tip = "Adesão baixa por tempo/duração: considere sessões mais curtas ou menos dias por semana.";
    else if (r.includes("too_hard")) tip = "Adesão baixa por dificuldade: considere exercícios mais simples ou menor volume.";
    else if (r.includes("motivation")) tip = "Adesão baixa por motivação: considere mais variedade e metas de curto prazo.";
    s.push({ tone: "warning", text: tip });
  }
  if (a.intensity === "very_light" || a.intensity === "light") {
    s.push({ tone: "info", text: "Achou o treino leve: há espaço para progredir carga, volume ou densidade." });
  } else if (a.intensity === "too_hard") {
    s.push({ tone: "warning", text: "Achou o treino excessivamente difícil: considere reduzir volume ou intensidade." });
  } else if (a.intensity === "hard") {
    s.push({ tone: "info", text: "Achou o treino difícil: mantenha a progressão com cautela." });
  }
  if (a.progress === "little" || a.progress === "none") {
    s.push({ tone: "info", text: "Pouca evolução percebida: revise o estímulo (exercícios, volume, intensidade) e compare com a avaliação física." });
  }
  if (a.days_per_week != null) {
    const cur = ctx.currentSessions;
    const diff = cur != null && cur > 0 && cur !== a.days_per_week ? ` (a ficha avaliada tem ${cur} treinos)` : "";
    s.push({ tone: "info", text: `Disponibilidade: ${a.days_per_week} ${a.days_per_week === 1 ? "dia" : "dias"} por semana${diff}.` });
  }
  if (a.session_time) {
    const t = a.session_time === "other" ? (a.session_time_other ?? "outro") : `até ${a.session_time} min`;
    s.push({ tone: "info", text: `Tempo por sessão: ${t}.` });
  }
  if (a.goals.includes("variety")) s.push({ tone: "info", text: "Pediu mais variedade de exercícios." });
  if (a.goals.includes("shorter")) s.push({ tone: "info", text: "Pediu treinos mais curtos." });
  if (a.replace_exercise_ids.length) s.push({ tone: "info", text: `Substituir: ${names(a.replace_exercise_ids)}.` });
  if (a.keep_exercise_ids.length) s.push({ tone: "info", text: `Manter: ${names(a.keep_exercise_ids)}.` });
  return s;
}
