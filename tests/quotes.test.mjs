import { test } from "node:test";
import assert from "node:assert/strict";
import { STARTER_QUOTES, pickQuote } from "../src/lib/workout/quotes.ts";

test("sorteio é estável por treino e cobre a lista", () => {
  const list = ["a", "b", "c", "d"];
  assert.equal(pickQuote(list, "log-1"), pickQuote(list, "log-1"));
  assert.equal(pickQuote([], "x"), null);
  const seen = new Set(Array.from({ length: 200 }, (_, i) => pickQuote(list, `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`)));
  assert.equal(seen.size, 4);
});

test("frases prontas cabem no limite do banco e não se repetem", () => {
  assert.ok(STARTER_QUOTES.length >= 15);
  assert.equal(new Set(STARTER_QUOTES).size, STARTER_QUOTES.length);
  for (const q of STARTER_QUOTES) assert.ok(q.trim().length >= 3 && q.length <= 280, q);
});
