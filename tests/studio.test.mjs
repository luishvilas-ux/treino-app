import { test } from "node:test";
import assert from "node:assert/strict";
import { monthWeeks, studioMonth } from "../src/lib/progress/core.ts";

test("semanas do mês recortadas (dez/2026 começa numa terça)", () => {
  const w = monthWeeks("2026-12");
  assert.deepEqual(w[0], { start: "2026-12-01", end: "2026-12-06" });
  assert.deepEqual(w[w.length - 1], { start: "2026-12-28", end: "2026-12-31" });
  assert.equal(w.length, 5);
});

test("painel do mês: totais, ranking, sumidos e semanas", () => {
  const students = [
    { id: "a", name: "Ana", active: true, createdAt: "2026-01-10T00:00:00Z" },
    { id: "b", name: "Bruno", active: true, createdAt: "2026-01-10T00:00:00Z" },
    { id: "c", name: "Carla", active: true, createdAt: "2026-12-05T00:00:00Z" },
    { id: "d", name: "Davi", active: false, createdAt: "2026-01-10T00:00:00Z" },
    { id: "e", name: "Eva", active: true, createdAt: "2026-01-10T00:00:00Z" },
  ];
  const W = (studentId, date, effort = null) => ({ studentId, date, effort });
  const workouts = [
    W("a", "2026-12-01", 8), W("a", "2026-12-03", 6), W("a", "2026-12-08"), W("b", "2026-12-02", 7),
    W("b", "2026-11-20"), W("e", "2026-10-02"), W("d", "2026-12-04"),
  ];
  const m = studioMonth({ month: "2026-12", today: "2026-12-10", students, workouts });
  assert.equal(m.workouts, 5);
  assert.equal(m.previousMonthWorkouts, 1);
  assert.equal(m.activeStudents, 4);
  assert.equal(m.studentsWhoTrained, 3); // inclui o inativo que treinou
  assert.equal(m.avgEffort, 7);
  assert.equal(m.newStudents, 1);
  assert.deepEqual(m.ranking.map((r) => [r.name, r.count]), [["Ana", 3], ["Bruno", 1], ["Davi", 1]]);
  // Carla (nova, sem treino) e Eva (último em outubro): Carla sem data vem primeiro.
  assert.deepEqual(m.missing.map((x) => [x.name, x.lastDate]), [["Carla", null], ["Eva", "2026-10-02"]]);
  assert.deepEqual(m.weeks.map((w) => [w.count, w.future]), [[4, false], [1, false], [0, true], [0, true], [0, true]]);
});

test("mês sem treinos", () => {
  const m = studioMonth({ month: "2026-02", today: "2026-12-10", students: [], workouts: [] });
  assert.equal(m.workouts, 0);
  assert.equal(m.avgPerStudent, 0);
  assert.equal(m.avgEffort, null);
  assert.equal(m.weeks.length, 5); // fev/2026 começa num domingo: 1, 2–8, 9–15, 16–22, 23–28
  assert.deepEqual(m.weeks[0], { start: "2026-02-01", end: "2026-02-01", count: 0, future: false });
});
