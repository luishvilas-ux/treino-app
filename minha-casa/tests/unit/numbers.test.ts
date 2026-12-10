import { test } from "node:test";
import assert from "node:assert/strict";
import { formatKm, numberInput, parseBRNumber } from "../../src/lib/numbers.ts";

test("parseBRNumber entende o formato brasileiro", () => {
  assert.equal(parseBRNumber("45.000"), 45000);
  assert.equal(parseBRNumber("45.000,5"), 45000.5);
  assert.equal(parseBRNumber("40,25"), 40.25);
  assert.equal(parseBRNumber("40.25"), 40.25);
  assert.equal(parseBRNumber("5,899"), 5.899);
  assert.equal(parseBRNumber(" 1.234 km"), 1234);
  assert.ok(Number.isNaN(parseBRNumber("")));
  assert.ok(Number.isNaN(parseBRNumber("abc")));
  assert.ok(Number.isNaN(parseBRNumber("1,2,3")));
});

test("formatKm e numberInput", () => {
  assert.equal(formatKm(45000.5).replace(/\s/g, " "), "45.000,5 km");
  assert.equal(numberInput(40.25), "40,25");
  assert.equal(numberInput(null), "");
});
