// Testes das regras puras do feedback. Rodar: node --test --experimental-strip-types tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answersSchema, normalizeAnswers, missingRequired, summaryColumns, feedbackAvailability,
  colorStatus, isCritical, studentCanEdit, dueNotices, buildSuggestions, resolveSettings,
  trainingStatus, daysUntil, shiftDate,
} from "../src/lib/feedback/core.ts";

const parse = (o) => answersSchema.parse(o);
const S = resolveSettings(null);
const U1 = "11111111-1111-4111-8111-111111111111";

test("datas: daysUntil / shiftDate", () => {
  assert.equal(daysUntil("2026-12-17", "2026-12-10"), 7);
  assert.equal(daysUntil("2026-12-09", "2026-12-10"), -1);
  assert.equal(shiftDate("2027-01-03", -7), "2026-12-27");
});

test("disponibilidade: abre exatamente N dias antes do término", () => {
  const base = { today: "2026-12-10", leadDays: 7, enabled: true };
  assert.equal(feedbackAvailability({ ...base, endDate: "2026-12-18" }).open, false);
  assert.equal(feedbackAvailability({ ...base, endDate: "2026-12-17" }).open, true);
  assert.equal(feedbackAvailability({ ...base, endDate: "2026-12-17" }).opensOn, "2026-12-10");
  assert.equal(feedbackAvailability({ ...base, endDate: "2026-12-01" }).open, true, "continua aberto depois do término");
  assert.equal(feedbackAvailability({ ...base, endDate: null }).open, false, "ficha sem término não abre sozinha");
});

test("disponibilidade: antecedência configurável e módulo desligado", () => {
  assert.equal(feedbackAvailability({ today: "2026-12-10", endDate: "2026-12-24", leadDays: 14, enabled: true }).open, true);
  assert.equal(feedbackAvailability({ today: "2026-12-10", endDate: "2026-12-12", leadDays: 7, enabled: false }).open, false);
});

test("disponibilidade: pedido manual do professor libera a qualquer momento", () => {
  const r = feedbackAvailability({ today: "2026-12-10", endDate: "2027-03-01", leadDays: 7, enabled: false, status: "requested" });
  assert.equal(r.open, true);
  assert.equal(r.requested, true);
});

test("validação: rejeita valores fora da lista e notas fora da faixa", () => {
  assert.throws(() => parse({ satisfaction: 6 }));
  assert.throws(() => parse({ adherence: "sempre" }));
  assert.throws(() => parse({ pain_level: 11 }));
  assert.throws(() => parse({ days_per_week: 0 }));
  assert.throws(() => parse({ keep_exercise_ids: ["não-é-uuid"] }));
  assert.doesNotThrow(() => parse({ satisfaction: 5, adherence: "most", keep_exercise_ids: [U1] }));
});

test("normalização: apaga campos condicionais que não se aplicam", () => {
  const a = normalizeAnswers(parse({
    adherence: "all", adherence_reasons: ["time"], has_pain: false, pain_regions: ["knees"], pain_level: 5,
    pain_notes: "x", goals: ["hypertrophy"], goals_other: "y", session_time: "60", session_time_other: "z",
  }));
  assert.deepEqual(a.adherence_reasons, []);
  assert.deepEqual(a.pain_regions, []);
  assert.equal(a.pain_level, undefined);
  assert.equal(a.pain_notes, undefined);
  assert.equal(a.goals_other, undefined);
  assert.equal(a.session_time_other, undefined);
  const b = normalizeAnswers(parse({ adherence: "few", adherence_reasons: ["time"], has_pain: true, pain_level: 4 }));
  assert.deepEqual(b.adherence_reasons, ["time"]);
  assert.equal(b.pain_level, 4);
});

test("obrigatórias: segue a configuração do professor", () => {
  const empty = parse({});
  assert.deepEqual(missingRequired(empty, S.required_questions), ["satisfaction", "adherence", "intensity", "progress", "pain"]);
  const ok = parse({ satisfaction: 4, adherence: "most", intensity: "right", progress: "moderate", has_pain: false });
  assert.deepEqual(missingRequired(ok, S.required_questions), []);
  assert.deepEqual(missingRequired(parse({ has_pain: true }), ["pain"]), ["pain"], "dor = sim exige a intensidade");
  assert.deepEqual(missingRequired(ok, ["availability", "goals"]), ["goals", "availability"]);
});

test("colunas-resumo: nível de dor só quando há dor", () => {
  assert.equal(summaryColumns(parse({ has_pain: false, pain_level: 7 })).pain_level, null);
  assert.equal(summaryColumns(parse({ has_pain: true, pain_level: 7 })).pain_level, 7);
});

test("cores: verde/amarelo/vermelho/azul/cinza", () => {
  assert.equal(colorStatus(null), "pending");
  assert.equal(colorStatus({ status: "draft" }), "pending");
  assert.equal(colorStatus({ status: "requested" }), "pending");
  assert.equal(colorStatus({ status: "submitted", satisfaction: 5 }), "received");
  assert.equal(colorStatus({ status: "submitted", has_pain: true }), "critical");
  assert.equal(colorStatus({ status: "submitted", satisfaction: 2 }), "critical");
  assert.equal(colorStatus({ status: "submitted", intensity: "too_hard" }), "critical");
  assert.equal(colorStatus({ status: "analyzed", has_pain: true }), "analyzed");
  assert.equal(colorStatus({ status: "used" }), "closed");
  assert.equal(colorStatus({ status: "closed" }), "closed");
  assert.equal(isCritical({ adherence: "few" }), true);
  assert.equal(isCritical({ adherence: "half", satisfaction: 3 }), false);
});

test("edição: aluno edita até o professor analisar/usar", () => {
  for (const s of [null, "requested", "draft", "submitted"]) assert.equal(studentCanEdit(s), true, s);
  for (const s of ["analyzed", "used", "closed"]) assert.equal(studentCanEdit(s), false, s);
});

test("lembretes: 7 dias (abre), 3 e 1 (lembra), 0 (professor)", () => {
  const n = (end, status = null, settings = S) =>
    dueNotices({ planId: "p", endDate: end, today: "2026-12-10", settings, feedbackStatus: status }).map((x) => x.key);
  assert.deepEqual(n("2026-12-18"), []);
  assert.deepEqual(n("2026-12-17"), ["feedback_open:p"]);
  assert.deepEqual(n("2026-12-13"), ["feedback_open:p", "feedback_remind:p:3"]);
  assert.deepEqual(n("2026-12-11"), ["feedback_open:p", "feedback_remind:p:1"]);
  assert.deepEqual(n("2026-12-10"), ["feedback_open:p", "feedback_ended:p"]);
  assert.deepEqual(n("2026-12-09"), []);
});

test("lembretes: param quando respondido; respeitam configuração", () => {
  const n = (status, settings = S) =>
    dueNotices({ planId: "p", endDate: "2026-12-13", today: "2026-12-10", settings, feedbackStatus: status }).map((x) => x.key);
  assert.deepEqual(n("submitted"), []);
  assert.deepEqual(n("analyzed"), []);
  assert.deepEqual(n("draft"), ["feedback_open:p", "feedback_remind:p:3"], "rascunho ainda não é resposta");
  assert.deepEqual(n(null, { ...S, notifications_enabled: false }), []);
  assert.deepEqual(n(null, { ...S, feedback_enabled: false }), []);
  assert.deepEqual(n(null, { ...S, reminder_days: [2] }), ["feedback_open:p"]);
  assert.deepEqual(dueNotices({ planId: "p", endDate: "2026-12-10", today: "2026-12-10", settings: S, feedbackStatus: "submitted" }).map((x) => x.key), ["feedback_ended:p"]);
});

test("sugestões: determinísticas, sem diagnóstico", () => {
  const a = normalizeAnswers(parse({
    satisfaction: 2, adherence: "half", adherence_reasons: ["time"], intensity: "light", progress: "little",
    has_pain: true, pain_regions: ["knees"], pain_level: 6, pain_exercise_ids: [U1],
    days_per_week: 3, session_time: "45", goals: ["variety"], replace_exercise_ids: [U1],
  }));
  const stored = { ...a, exercise_names: { [U1]: "Agachamento livre" } };
  const s1 = buildSuggestions(stored, { currentSessions: 4 });
  const s2 = buildSuggestions(stored, { currentSessions: 4 });
  assert.deepEqual(s1, s2);
  const all = s1.map((x) => x.text).join(" | ");
  assert.match(all, /Joelhos, intensidade 6\/10/);
  assert.match(all, /Agachamento livre/);
  assert.match(all, /sessões mais curtas/);
  assert.match(all, /3 dias por semana \(a ficha avaliada tem 4 treinos\)/);
  assert.match(all, /até 45 min/);
  assert.equal(s1[0].tone, "danger");
  assert.doesNotMatch(all, /tendinite|lesão|diagnóstico|remédio/i);
  assert.deepEqual(buildSuggestions(parse({})), []);
});

test("situação do treino", () => {
  assert.equal(trainingStatus(null).label, "Em andamento");
  assert.equal(trainingStatus(30).label, "Em andamento");
  assert.equal(trainingStatus(5).label, "Termina em 5 dias");
  assert.equal(trainingStatus(0).label, "Termina hoje");
  assert.equal(trainingStatus(-2).label, "Ciclo encerrado");
});
