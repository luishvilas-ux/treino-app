import { test } from "node:test";
import assert from "node:assert/strict";
import { routineSeconds, sessionFocus, stretchFor, warmupFor } from "../src/lib/workout/routines.ts";

test("foco do treino pelos grupos musculares", () => {
  assert.equal(sessionFocus(["Peito", "Ombros", "Tríceps"]), "upper");
  assert.equal(sessionFocus(["Quadríceps", "Glúteos", "Abdômen"]), "lower");
  assert.equal(sessionFocus(["Peito", "Quadríceps"]), "full");
  assert.equal(sessionFocus(["Costas", "Bíceps", "Costas", "Panturrilha"]), "upper");
  assert.equal(sessionFocus([null, "Cardio"]), "full");
  assert.equal(sessionFocus([]), "full");
});

test("rotinas têm entre 3 e 8 minutos e passos válidos", () => {
  for (const f of ["upper", "lower", "full"]) {
    for (const r of [warmupFor(f), stretchFor(f)]) {
      const sec = routineSeconds(r);
      assert.ok(sec >= 180 && sec <= 480, `${r.title}: ${sec}s`);
      for (const st of r.steps) {
        assert.ok(st.seconds >= 15 && st.howTo.length > 10);
        assert.ok(!st.perSide, "passos por lado devem estar expandidos");
      }
    }
  }
});

test("alongamento por lado vira direito e esquerdo", () => {
  const names = stretchFor("upper").steps.map((s) => s.name);
  assert.ok(names.includes("Ombro cruzado (direito)") && names.includes("Ombro cruzado (esquerdo)"));
});
