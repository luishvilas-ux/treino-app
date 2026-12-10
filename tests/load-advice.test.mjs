import { test } from "node:test";
import assert from "node:assert/strict";
import { loadAdvice, loadStep } from "../src/lib/progress/load-advice.ts";

const S = (load, reps, completed = true) => ({ load, reps, completed });
const base = { prescribedSets: 3, repsMin: 8, repsMax: 12, rpe: 7 };

test("sobe quando fez todas as séries no topo da faixa", () => {
  assert.deepEqual(loadAdvice({ ...base, sets: [S(40, 12), S(40, 12), S(40, 12)] }), { kind: "up", from: 40, to: 42, reps: 12 });
});

test("não sobe com esforço alto ou séries faltando", () => {
  assert.equal(loadAdvice({ ...base, rpe: 9, sets: [S(40, 12), S(40, 12), S(40, 12)] }), null);
  assert.equal(loadAdvice({ ...base, sets: [S(40, 12), S(40, 12)] }), null);
  assert.equal(loadAdvice({ ...base, sets: [S(40, 12), S(40, 12), S(40, 12, false)] }), null);
});

test("dentro da faixa: sem aviso", () => {
  assert.equal(loadAdvice({ ...base, sets: [S(40, 10), S(40, 9), S(40, 8)] }), null);
});

test("mantém quando metade ou mais ficou abaixo do mínimo", () => {
  assert.deepEqual(loadAdvice({ ...base, sets: [S(40, 9), S(40, 7), S(40, 7)] }), { kind: "hold", from: 40, to: 40, reps: 8 });
});

test("baixa quando todas ficaram bem abaixo do mínimo ou com esforço máximo", () => {
  assert.deepEqual(loadAdvice({ ...base, sets: [S(40, 6), S(40, 5), S(40, 6)] }), { kind: "down", from: 40, to: 38, reps: 8 });
  assert.deepEqual(loadAdvice({ ...base, rpe: 10, sets: [S(100, 7), S(100, 7), S(100, 7)] }), { kind: "down", from: 100, to: 95, reps: 8 });
  // só 1 rep abaixo, esforço normal → manter
  assert.equal(loadAdvice({ ...base, sets: [S(40, 7), S(40, 7), S(40, 7)] }).kind, "hold");
});

test("considera só as séries na carga máxima; ignora não concluídas e sem carga", () => {
  assert.equal(loadAdvice({ ...base, sets: [S(30, 6), S(40, 10), S(40, 9)] }), null);
  assert.equal(loadAdvice({ ...base, sets: [S(null, 12), S(0, 12)] }), null);
  assert.equal(loadAdvice({ ...base, sets: [] }), null);
});

test("faixa fixa (sem máximo) e degraus", () => {
  assert.equal(loadAdvice({ ...base, repsMax: null, repsMin: 10, sets: [S(8, 10), S(8, 10), S(8, 10)] }).to, 9);
  assert.deepEqual([loadStep(5), loadStep(20), loadStep(80)], [1, 2, 5]);
  // carga pequena demais para baixar: mantém
  assert.equal(loadAdvice({ ...base, rpe: 10, sets: [S(1, 3), S(1, 3)] }).kind, "hold");
});
