// Testes de recordes, sequências, conquistas e resumo mensal. Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { achievements, bestLoads, monthRange, monthSummary, recordEvents, shiftMonthStr, weekStart, weekStreaks } from "../src/lib/progress/core.ts";

const s = (exerciseId, load, date, reps = 10, logId = date) => ({ exerciseId, exerciseName: exerciseId === "a" ? "Supino" : "Leg press", load, reps, date, logId });

test("maior carga por exercício ignora vazios", () => {
  const b = bestLoads([s("a", 40), s("a", 45), s("a", null), s("b", 100), s(null, 500)]);
  assert.equal(b.get("a"), 45);
  assert.equal(b.get("b"), 100);
  assert.equal(b.size, 2);
});

test("recordes: só quando supera a maior anterior; primeira vez não conta", () => {
  const ev = recordEvents([
    s("a", 40, "2026-11-01"), s("a", 40, "2026-11-08"), s("a", 42.5, "2026-11-15"), s("a", 45, "2026-11-15"),
    s("a", 44, "2026-11-22"), s("a", 47.5, "2026-12-02"), s("b", 100, "2026-12-02"),
  ]);
  assert.deepEqual(ev.map((e) => [e.load, e.previous, e.date]), [[45, 40, "2026-11-15"], [47.5, 45, "2026-12-02"]]);
});

test("semana começa na segunda", () => {
  assert.equal(weekStart("2026-12-10"), "2026-12-07"); // quinta
  assert.equal(weekStart("2026-12-13"), "2026-12-07"); // domingo
  assert.equal(weekStart("2026-12-14"), "2026-12-14"); // segunda
});

test("sequência de semanas: atual e melhor", () => {
  const dates = ["2026-10-05", "2026-10-12", "2026-11-16", "2026-11-23", "2026-11-30", "2026-12-08"];
  const r = weekStreaks(dates, "2026-12-10");
  assert.equal(r.current, 4);
  assert.equal(r.best, 4);
  assert.equal(r.trainedThisWeek, true);
  assert.equal(weekStreaks(dates, "2026-12-16").current, 4, "semana atual sem treino ainda não quebra");
  assert.equal(weekStreaks(dates, "2026-12-23").current, 0, "duas semanas sem treino quebra");
  assert.deepEqual(weekStreaks([], "2026-12-10"), { current: 0, best: 0, trainedThisWeek: false });
});

test("conquistas: ganhas e progresso", () => {
  const a = achievements({ workouts: 12, bestStreak: 3, records: 0 });
  const by = Object.fromEntries(a.map((x) => [x.key, x]));
  assert.equal(by.first.earned, true);
  assert.equal(by.w10.earned, true);
  assert.equal(by.w25.earned, false);
  assert.equal(by.w25.progress, 12 / 25);
  assert.equal(by.s4.progress, 0.75);
  assert.equal(by.r1.earned, false);
});

test("meses", () => {
  assert.deepEqual(monthRange("2026-02"), { start: "2026-02-01", end: "2026-02-28", days: 28 });
  assert.equal(monthRange("2028-02").end, "2028-02-29");
  assert.equal(shiftMonthStr("2026-01", -1), "2025-12");
  assert.equal(shiftMonthStr("2026-12", 1), "2027-01");
});

test("resumo do mês", () => {
  const workouts = [
    { id: "1", date: "2026-11-28", effort: 7, minutes: 50 },
    { id: "2", date: "2026-12-02", effort: 8, minutes: 60 },
    { id: "3", date: "2026-12-09", effort: 6, minutes: 40 },
    { id: "4", date: "2026-12-09", effort: null, minutes: null },
  ];
  const sets = [s("a", 40, "2026-11-28"), s("a", 42.5, "2026-12-02"), s("a", 45, "2026-12-09", 8), s("b", 100, "2026-12-09", 12)];
  const m = monthSummary({ month: "2026-12", workouts, sets, previousMonthWorkouts: 1 });
  assert.equal(m.workouts, 3);
  assert.equal(m.trainingDays, 2);
  assert.equal(m.avgEffort, 7);
  assert.equal(m.avgMinutes, 50);
  assert.equal(m.volumeKg, 425 + 360 + 1200);
  assert.deepEqual(m.records.map((r) => r.load), [42.5, 45]);
  assert.deepEqual(m.topExercises[0], { id: "a", name: "Supino", sessions: 2, first: 42.5, last: 45 });
});

test("monthSummary: no mês corrente, a média semanal usa só os dias já passados", () => {
  const workouts = ["2026-12-01", "2026-12-03", "2026-12-08", "2026-12-10"].map((date, i) => ({ id: "w" + i, date, effort: null, minutes: null }));
  const full = monthSummary({ month: "2026-12", workouts, sets: [], previousMonthWorkouts: 0 });
  const partial = monthSummary({ month: "2026-12", workouts, sets: [], previousMonthWorkouts: 0, today: "2026-12-14" });
  assert.equal(full.perWeek, 0.9); // 4 treinos em 31 dias
  assert.equal(partial.perWeek, 2); // 4 treinos em 14 dias
  const past = monthSummary({ month: "2026-11", workouts, sets: [], previousMonthWorkouts: 0, today: "2026-12-14" });
  assert.equal(past.perWeek, 0); // outro mês: nenhum treino de novembro
});

test("weekDays: semana de segunda a domingo com hoje e treinos", async () => {
  const { weekDays } = await import("../src/lib/progress/core.ts");
  // 10/12/2026 é quinta-feira
  const w = weekDays(["2026-12-07", "2026-12-09", "2026-12-01"], "2026-12-10");
  assert.equal(w.length, 7);
  assert.equal(w[0].date, "2026-12-07");
  assert.equal(w[6].date, "2026-12-13");
  assert.deepEqual(w.map((d) => d.done), [true, false, true, false, false, false, false]);
  assert.equal(w[3].isToday, true);
  assert.equal(w[4].isFuture, true);
  assert.equal(w[2].isFuture, false);
});
