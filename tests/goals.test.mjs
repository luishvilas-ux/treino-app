// Metas e desafios. Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { challengeStatus, goalProgress } from "../src/lib/goals.ts";

const ctx = { weekCount: 2, bestLoads: new Map([["sup", 55]]) };

test("meta de frequência", () => {
  const g = goalProgress({ id: "1", kind: "weekly_workouts", target: 3, exercise_id: null, exercise_name: null }, ctx);
  assert.equal(g.title, "Treinar 3× por semana");
  assert.equal(g.value, "2/3");
  assert.equal(g.detail, "Falta 1 treino nesta semana");
  assert.equal(g.done, false);
  const done = goalProgress({ id: "1", kind: "weekly_workouts", target: 2, exercise_id: null, exercise_name: null }, ctx);
  assert.equal(done.done, true);
  assert.equal(done.ratio, 1);
});

test("meta de carga", () => {
  const g = goalProgress({ id: "2", kind: "exercise_load", target: 60, exercise_id: "sup", exercise_name: "Supino" }, ctx);
  assert.equal(g.title, "Supino: 60 kg");
  assert.equal(g.value, "55 kg");
  assert.match(g.detail, /faltam 5 kg/);
  assert.ok(Math.abs(g.ratio - 55 / 60) < 1e-9);
  const none = goalProgress({ id: "3", kind: "exercise_load", target: 22.5, exercise_id: "x", exercise_name: "Rosca" }, ctx);
  assert.equal(none.title, "Rosca: 22,5 kg");
  assert.equal(none.value, "—");
  assert.equal(none.ratio, 0);
});

test("desafio: em andamento, ainda não começou, terminou", () => {
  const ch = { target: 12, starts_on: "2026-12-01", ends_on: "2026-12-31" };
  assert.deepEqual(challengeStatus(ch, 9, "2026-12-28"), { state: "running", daysLeft: 3, ratio: 0.75, done: false, left: 3 });
  assert.equal(challengeStatus(ch, 0, "2026-11-30").state, "soon");
  assert.equal(challengeStatus(ch, 13, "2027-01-02").state, "ended");
  assert.equal(challengeStatus(ch, 13, "2027-01-02").done, true);
});
