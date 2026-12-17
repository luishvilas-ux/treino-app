// Datas e horas sempre no fuso de Brasília, mesmo com o servidor em UTC. Rodar: npm test
// Simula o servidor da Vercel, que roda em UTC.
process.env.TZ = "UTC";

import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDate, formatDateTime, relativeDay, toBRDate } from "../src/lib/utils.ts";

// 23h30 de 17/12 em Brasília = 02h30 de 18/12 em UTC.
const noite = "2026-12-18T02:30:00Z";

test("hora do treino aparece no horário de Brasília", () => {
  assert.equal(formatDateTime(noite), "17/12, 23:30");
});

test("data de um instante usa o dia de Brasília", () => {
  assert.equal(formatDate(noite), "17/12/2026");
  assert.equal(toBRDate(noite), "2026-12-17");
});

test("datas puras (AAAA-MM-DD) não voltam um dia", () => {
  assert.equal(formatDate("2026-12-01"), "01/12/2026");
});

test("relativeDay compara dias no fuso de Brasília", () => {
  const agora = new Date().toISOString();
  assert.equal(relativeDay(agora), "hoje");
  const antigo = "2026-01-10T02:00:00Z"; // 09/01 23h em Brasília
  assert.equal(relativeDay(antigo), "09/01/2026");
});
