// Mini-gráfico de evolução. Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { trendGeometry } from "../src/lib/workout/trend.ts";

const d = (i) => `2026-12-${String(i + 1).padStart(2, "0")}T10:00:00Z`;

test("sem dados: null", () => assert.equal(trendGeometry([], 200, 60), null));

test("subindo: primeiro embaixo, último em cima, diferença", () => {
  const g = trendGeometry([30, 32.5, 35].map((load, i) => ({ date: d(i), load, reps: 10 })), 200, 60);
  assert.equal(g.direction, "up");
  assert.equal(g.diff, 5);
  assert.equal(g.points[0].x, 8);
  assert.equal(g.points[2].x, 192);
  assert.ok(g.points[0].y > g.points[2].y);
});

test("um ponto só fica no centro; carga igual fica reta", () => {
  const one = trendGeometry([{ date: d(0), load: 40, reps: null }], 200, 60);
  assert.equal(one.points[0].x, 100);
  const flat = trendGeometry([40, 40].map((load, i) => ({ date: d(i), load, reps: 8 })), 200, 60);
  assert.equal(flat.direction, "flat");
  assert.equal(flat.points[0].y, flat.points[1].y);
  assert.equal(flat.points[0].y, 30);
});
