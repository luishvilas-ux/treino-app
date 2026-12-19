// Resumo para compartilhar treino. Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeForShare, shareText, formatMinutes } from "../src/lib/workout/share.ts";

const S = (id, name, load, reps, completed = true) => ({ exercise_id: id, exercise_name: name, load_kg: load, reps_done: reps, completed });

test("summarizeForShare: melhor série, volume, recordes", () => {
  const r = summarizeForShare(
    [S("a", "Agachamento", 60, 8), S("a", "Agachamento", 62.5, 6), S("a", "Agachamento", 80, 8, false), S("b", "Prancha", null, 30), S("c", "Supino", 40, 10)],
    new Map([["a", 60], ["c", 40]]),
  );
  assert.equal(r.sets, 4);
  assert.equal(r.volumeKg, Math.round(60 * 8 + 62.5 * 6 + 40 * 10));
  assert.deepEqual(r.exercises, [
    { name: "Agachamento", best: "62,5 kg × 6", record: true },
    { name: "Prancha", best: "30 reps", record: false },
    { name: "Supino", best: "40 kg × 10", record: false },
  ]);
  assert.equal(r.records, 1);
});

test("summarizeForShare: primeira vez no exercício não conta como recorde", () => {
  const r = summarizeForShare([S("a", "Remada", 30, 12)], new Map());
  assert.equal(r.records, 0);
});

test("shareText e formatMinutes", () => {
  assert.equal(formatMinutes(45), "45 min");
  assert.equal(formatMinutes(65), "1h05");
  assert.equal(shareText({ sessionName: "A", minutes: 50, sets: 12, records: 1 }), "Treino A concluído! 💪\n50 min · 12 séries · 1 recorde 🏆");
  assert.equal(shareText({ sessionName: "", minutes: null, sets: 0, records: 0, siteUrl: "https://x.app" }), "Treino concluído! 💪\nhttps://x.app");
});
