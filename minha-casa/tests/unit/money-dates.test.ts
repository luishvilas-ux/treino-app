import { test } from "node:test";
import assert from "node:assert/strict";
import { toCents, centsToDecimal, formatBRL, sumMoney, splitInstallments, percentChange } from "../../src/lib/money.ts";
import { formatDate, parseBRDate, addMonths, monthRange, resolvePeriod, todayISO, diffDays } from "../../src/lib/dates.ts";

test("conversão de valores para centavos", () => {
  assert.equal(toCents("1.234,56"), 123456);
  assert.equal(toCents("R$ 1.234,56"), 123456);
  assert.equal(toCents("1234.56"), 123456);
  assert.equal(toCents(0.1 + 0.2), 30);
  assert.equal(toCents("10"), 1000);
  assert.equal(toCents("10,5"), 1050);
  assert.equal(toCents("-5,00"), -500);
  assert.ok(Number.isNaN(toCents("abc")));
  assert.equal(centsToDecimal(123456), "1234.56");
  assert.equal(centsToDecimal(-5), "-0.05");
});

test("formatação em Real e soma sem erro de ponto flutuante", () => {
  assert.equal(formatBRL("1234.5"), "R$ 1.234,50");
  assert.equal(sumMoney(["0.10", "0.20", 0.3]), 60);
  assert.deepEqual(splitInstallments(10000, 3), [3334, 3333, 3333]);
  assert.equal(splitInstallments(10000, 3).reduce((a, b) => a + b), 10000);
  assert.equal(percentChange(110, 100), 10);
  assert.equal(percentChange(10, 0), null);
});

test("datas no formato brasileiro", () => {
  assert.equal(formatDate("2026-03-05"), "05/03/2026");
  assert.equal(parseBRDate("05/03/2026"), "2026-03-05");
  assert.equal(parseBRDate("31/02/2026"), null);
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
  assert.deepEqual(monthRange(2028, 2), { start: "2028-02-01", end: "2028-02-29" });
  assert.equal(diffDays("2026-12-31", "2027-01-01"), 1);
});

test("fuso de São Paulo: 01h UTC ainda é o dia anterior", () => {
  assert.equal(todayISO(new Date("2027-01-01T01:00:00Z")), "2026-12-31");
});

test("seleção de período (mês, ano, personalizado e virada de ano)", () => {
  assert.deepEqual(resolvePeriod({}, "2026-12-10").start, "2026-12-01");
  assert.equal(resolvePeriod({ mes: "2027-01" }).end, "2027-01-31");
  assert.equal(resolvePeriod({ ano: "2025" }).end, "2025-12-31");
  assert.equal(resolvePeriod({ de: "2026-01-10", ate: "2026-02-10" }).kind, "custom");
  assert.equal(resolvePeriod({ de: "2026-03-10", ate: "2026-02-10" }, "2026-12-10").kind, "month");
});
