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

test("colar várias frases: tira numeração, marcadores e repetidas", async () => {
  const { parseQuoteLines } = await import("../src/lib/workout/quotes.ts");
  const input = `1. Um passo, outro passo, e olha onde eu cheguei.
2) Se hoje foi pesado, eu sei o quanto eu fiz.

- Meu ritmo é meu, meu caminho também.
• "Foi no meu tempo, mas eu fui até o fim."
10 - Já dei meu melhor por hoje.
3. ok
Já dei meu melhor por hoje.
${"a".repeat(300)}`;
  const { ok, skipped } = parseQuoteLines(input, ["Meu ritmo é meu, meu caminho também."]);
  assert.deepEqual(ok, [
    "Um passo, outro passo, e olha onde eu cheguei.",
    "Se hoje foi pesado, eu sei o quanto eu fiz.",
    "Foi no meu tempo, mas eu fui até o fim.",
    "Já dei meu melhor por hoje.",
  ]);
  assert.equal(skipped.length, 2); // "ok" curta demais e a de 300 caracteres
  // Frase que começa com número mas não é numeração continua inteira
  assert.deepEqual(parseQuoteLines("100 treinos começam com o primeiro.").ok, ["100 treinos começam com o primeiro."]);
});
