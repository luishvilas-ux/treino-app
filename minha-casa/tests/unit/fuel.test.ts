import { test } from "node:test";
import assert from "node:assert/strict";
import { computeConsumption, WAITING_MESSAGE, distanceInPeriod, fuelPriceFromTotal, fuelTotalFromPrice, type FuelLog } from "../../src/lib/fuel.ts";

let n = 0;
const log = (odometer: number, liters: number, fullTank: boolean, fuelType = "gasoline", totalAmount = liters * 6): FuelLog => ({
  id: `l${++n}`, filledAt: `2026-05-${String(10 + n).padStart(2, "0")}T10:00:00-03:00`, odometer, liters, totalAmount, fuelType, fullTank,
});

test("sem dados suficientes mostra a mensagem de espera", () => {
  n = 0;
  assert.equal(computeConsumption([]).message, WAITING_MESSAGE);
  assert.equal(computeConsumption([log(1000, 40, true)]).message, WAITING_MESSAGE);
  // Só parciais depois da referência: ainda sem média
  const r = computeConsumption([log(1000, 40, true), log(1200, 15, false)]);
  assert.equal(r.hasData, false);
  assert.equal(r.avgKmPerLiter, null);
});

test("tanque cheio a tanque cheio, somando parciais e excluindo a referência", () => {
  n = 0;
  const r = computeConsumption([
    log(50000, 40, true),   // referência: litros NÃO entram
    log(50300, 20, false),  // parcial
    log(50600, 25, true),   // fecha: 600 km / (20 + 25) L
  ]);
  assert.equal(r.intervals.length, 1);
  assert.equal(r.intervals[0].distance, 600);
  assert.equal(r.intervals[0].liters, 45);
  assert.equal(r.intervals[0].kmPerLiter, 13.33);
  assert.equal(r.intervals[0].litersPer100km, 7.5);
  assert.equal(r.intervals[0].costPerKm, 0.45); // (120 + 150) / 600
});

test("parciais antes da primeira referência são ignorados", () => {
  n = 0;
  const r = computeConsumption([log(900, 10, false), log(1000, 30, true), log(1400, 40, true)]);
  assert.equal(r.intervals.length, 1);
  assert.equal(r.intervals[0].kmPerLiter, 10);
});

test("média consolidada = distância total / litros totais (não média aritmética)", () => {
  n = 0;
  const r = computeConsumption([
    log(0, 40, true),
    log(100, 10, true),  // 10 km/l (100 km)
    log(1100, 50, true), // 20 km/l (1000 km)
  ]);
  // Média aritmética seria 15; a correta é 1100 / 60 = 18,33
  assert.equal(r.avgKmPerLiter, 18.33);
  assert.equal(r.best?.kmPerLiter, 20);
  assert.equal(r.worst?.kmPerLiter, 10);
});

test("mistura de combustíveis não é atribuída a um único combustível", () => {
  n = 0;
  const r = computeConsumption([
    log(0, 40, true, "gasoline"),
    log(400, 40, true, "gasoline"),  // gasolina pura: 10 km/l
    log(700, 40, true, "ethanol"),   // tanque tinha gasolina -> misto
    log(980, 40, true, "ethanol"),   // etanol puro: 7 km/l
    log(1100, 10, false, "gasoline"),
    log(1300, 30, true, "ethanol"),  // parcial de gasolina no meio -> misto
  ]);
  assert.deepEqual(r.intervals.map((i) => i.mixed), [false, true, false, true]);
  assert.deepEqual(r.byFuel.find((f) => f.fuelType === "gasoline"), { fuelType: "gasoline", distance: 400, liters: 40, kmPerLiter: 10 });
  assert.deepEqual(r.byFuel.find((f) => f.fuelType === "ethanol"), { fuelType: "ethanol", distance: 280, liters: 40, kmPerLiter: 7 });
});

test("lançamento retroativo e exclusão recalculam tudo (função pura)", () => {
  n = 0;
  const a = log(0, 40, true), b = log(500, 50, true), c = log(1000, 50, true);
  assert.equal(computeConsumption([a, b, c]).avgKmPerLiter, 10);
  // Inclusão retroativa de um parcial entre a e b (fora de ordem na lista)
  const retro: FuelLog = { ...log(250, 10, false), filledAt: "2026-05-11T18:00:00-03:00" };
  const r = computeConsumption([c, a, b, retro]);
  assert.equal(r.intervals[0].liters, 60);
  assert.equal(r.intervals[0].kmPerLiter, 8.33);
  // Exclusão do tanque cheio do meio: a -> c vira um intervalo só
  const r2 = computeConsumption([a, c]);
  assert.equal(r2.intervals.length, 1);
  assert.equal(r2.intervals[0].liters, 50);
});

test("odômetro fora de ordem é sinalizado", () => {
  n = 0;
  const r = computeConsumption([log(1000, 40, true), log(900, 10, true), log(1500, 40, true)]);
  assert.equal(r.invalidLogIds.length, 1);
  assert.equal(r.intervals.length, 1);
});

test("totais, preço médio ponderado e alerta de variação", () => {
  n = 0;
  const r = computeConsumption([
    log(0, 40, true, "gasoline", 240), log(400, 40, true, "gasoline", 240),
    log(800, 40, true, "gasoline", 240), log(1100, 40, true, "gasoline", 260),
  ]);
  assert.equal(r.totalLiters, 160);
  assert.equal(r.totalSpent, 980);
  assert.equal(r.avgPricePerLiter, 6.125);
  assert.ok(r.lastVsAvgPct !== null && r.lastVsAvgPct < -15, "queda de consumo detectada");
});

test("km no período e preço/total", () => {
  const readings = [
    { at: "2026-04-28T10:00:00", odometer: 1000 },
    { at: "2026-05-05T10:00:00", odometer: 1300 },
    { at: "2026-05-30T10:00:00", odometer: 1800 },
  ];
  assert.equal(distanceInPeriod(readings, "2026-05-01", "2026-05-31"), 800);
  assert.equal(fuelPriceFromTotal(250, 40), 6.25);
  assert.equal(fuelTotalFromPrice(5.899, 37.5), 221.21);
});
