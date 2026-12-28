// Mensagens do resumo semanal. Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupWeekMessage, missYouMessage } from "../src/lib/weekly-message.ts";

const rows = [
  { name: "Ana Souza", workouts: 4, records: [{ exercise: "Supino", load: 42.5 }], public: true },
  { name: "Bruno Lima", workouts: 3, records: [{ exercise: "Terra", load: 100 }], public: false },
  { name: "Carla Dias", workouts: 0, records: [], public: true },
];

test("turma: totais incluem todos, nomes só de quem participa do feed", () => {
  const m = groupWeekMessage(rows, { trainerName: "Luis Vilas" });
  assert.match(m, /7 treinos feitos por 2 pessoas/);
  assert.match(m, /2 recordes batidos/);
  assert.match(m, /• Ana: 4 treinos · recorde no Supino \(42,5 kg\)/);
  assert.doesNotMatch(m, /Bruno/);
  assert.doesNotMatch(m, /Carla/);
  assert.match(m, /— Luis$/);
});

test("turma: semana sem treinos", () => {
  assert.match(groupWeekMessage([{ ...rows[2] }]), /Semana mais tranquila/);
});

test("mensagem particular para quem sumiu", () => {
  assert.equal(missYouMessage("Carla Dias", 9, "Luis"), "Oi, Carla! Tudo bem? 😊\nSenti sua falta nos treinos (já faz 9 dias). Vamos voltar esta semana? Se precisar, ajusto a ficha para você.\n— Luis");
  assert.match(missYouMessage("Carla", null), /ainda não registrou nenhum treino/);
});
