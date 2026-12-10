/**
 * Cálculo de consumo pelo método TANQUE CHEIO A TANQUE CHEIO.
 *
 * Regras:
 *  - O primeiro abastecimento com tanque cheio é a referência inicial.
 *  - Abastecimentos parciais não geram média própria.
 *  - Entre dois tanques cheios: litros = parciais intermediários + litros do
 *    tanque cheio final. Os litros do abastecimento de referência NÃO entram.
 *  - Consumo do intervalo = distância / litros.
 *  - Médias consolidadas = distância total válida / litros totais dos intervalos
 *    (nunca a média aritmética dos consumos).
 *  - Intervalo com mais de um combustível (incluindo o combustível que já
 *    estava no tanque na referência) é marcado como "misto" e não é atribuído
 *    a um único combustível.
 *  - Função pura: recalcula tudo a partir da lista, então edições, exclusões e
 *    lançamentos retroativos são refletidos automaticamente.
 */

export const WAITING_MESSAGE = "Aguardando dados para cálculo de consumo";

export type FuelLog = {
  id: string;
  filledAt: string; // ISO (data e hora)
  odometer: number;
  liters: number;
  totalAmount: number; // em reais
  fuelType: string;
  fullTank: boolean;
};

export type ConsumptionInterval = {
  fromLogId: string;
  toLogId: string;
  fromOdometer: number;
  toOdometer: number;
  startAt: string;
  endAt: string;
  distance: number;
  liters: number;
  cost: number;
  kmPerLiter: number;
  litersPer100km: number;
  costPerKm: number;
  fuelTypes: string[];
  mixed: boolean;
  /** Combustível do intervalo quando identificável (não misto). */
  fuelType: string | null;
};

export type ConsumptionSummary = {
  intervals: ConsumptionInterval[];
  hasData: boolean;
  message: string | null;
  totalDistance: number;
  totalLitersInIntervals: number;
  avgKmPerLiter: number | null;
  avgLitersPer100km: number | null;
  avgCostPerKm: number | null;
  best: ConsumptionInterval | null;
  worst: ConsumptionInterval | null;
  byFuel: Array<{ fuelType: string; distance: number; liters: number; kmPerLiter: number }>;
  /** Totais de TODOS os abastecimentos (não só dos intervalos). */
  totalLiters: number;
  totalSpent: number;
  avgPricePerLiter: number | null;
  /** Registros com odômetro fora de ordem (não deveriam existir; o banco valida). */
  invalidLogIds: string[];
  /** Variação do último intervalo em relação à média (alerta de consumo). */
  lastVsAvgPct: number | null;
};

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export function sortLogs(logs: FuelLog[]): FuelLog[] {
  return [...logs].sort((a, b) =>
    a.filledAt === b.filledAt ? a.odometer - b.odometer : a.filledAt < b.filledAt ? -1 : 1,
  );
}

export function computeConsumption(input: FuelLog[]): ConsumptionSummary {
  const logs = sortLogs(input);
  const intervals: ConsumptionInterval[] = [];
  const invalidLogIds: string[] = [];

  // Detecta odômetro fora de ordem cronológica.
  let maxSoFar = -Infinity;
  for (const l of logs) {
    if (l.odometer < maxSoFar) invalidLogIds.push(l.id);
    else maxSoFar = l.odometer;
  }
  const valid = logs.filter((l) => !invalidLogIds.includes(l.id));

  let ref: FuelLog | null = null;
  let liters = 0;
  let cost = 0;
  let fuels = new Set<string>();

  for (const l of valid) {
    if (!ref) {
      if (l.fullTank) ref = l; // primeira referência; parciais anteriores são ignorados
      continue;
    }
    liters += l.liters;
    cost += l.totalAmount;
    fuels.add(l.fuelType);
    if (l.fullTank) {
      const distance = l.odometer - ref.odometer;
      if (distance > 0 && liters > 0) {
        // O combustível que estava no tanque na referência também conta para "misto".
        const all = new Set([ref.fuelType, ...fuels]);
        const mixed = all.size > 1;
        const kmPerLiter = distance / liters;
        intervals.push({
          fromLogId: ref.id,
          toLogId: l.id,
          fromOdometer: ref.odometer,
          toOdometer: l.odometer,
          startAt: ref.filledAt,
          endAt: l.filledAt,
          distance: round(distance, 1),
          liters: round(liters, 3),
          cost: round(cost),
          kmPerLiter: round(kmPerLiter),
          litersPer100km: round(100 / kmPerLiter),
          costPerKm: round(cost / distance, 3),
          fuelTypes: [...all].sort(),
          mixed,
          fuelType: mixed ? null : l.fuelType,
        });
      }
      ref = l;
      liters = 0;
      cost = 0;
      fuels = new Set();
    }
  }

  const totalDistance = intervals.reduce((s, i) => s + i.distance, 0);
  const totalLitersInIntervals = intervals.reduce((s, i) => s + i.liters, 0);
  const totalIntervalCost = intervals.reduce((s, i) => s + i.cost, 0);
  const avgKmPerLiter = totalLitersInIntervals > 0 ? round(totalDistance / totalLitersInIntervals) : null;

  const byFuelMap = new Map<string, { distance: number; liters: number }>();
  for (const i of intervals) {
    if (!i.fuelType) continue;
    const cur = byFuelMap.get(i.fuelType) ?? { distance: 0, liters: 0 };
    cur.distance += i.distance;
    cur.liters += i.liters;
    byFuelMap.set(i.fuelType, cur);
  }

  const totalLiters = round(logs.reduce((s, l) => s + l.liters, 0), 3);
  const totalSpent = round(logs.reduce((s, l) => s + l.totalAmount, 0));
  const sortedByKml = [...intervals].sort((a, b) => a.kmPerLiter - b.kmPerLiter);
  const last = intervals.at(-1);

  return {
    intervals,
    hasData: intervals.length > 0,
    message: intervals.length > 0 ? null : WAITING_MESSAGE,
    totalDistance: round(totalDistance, 1),
    totalLitersInIntervals: round(totalLitersInIntervals, 3),
    avgKmPerLiter,
    avgLitersPer100km: avgKmPerLiter ? round(100 / avgKmPerLiter) : null,
    avgCostPerKm: totalDistance > 0 ? round(totalIntervalCost / totalDistance, 3) : null,
    best: sortedByKml.at(-1) ?? null,
    worst: sortedByKml[0] ?? null,
    byFuel: [...byFuelMap.entries()].map(([fuelType, v]) => ({
      fuelType,
      distance: round(v.distance, 1),
      liters: round(v.liters, 3),
      kmPerLiter: round(v.distance / v.liters),
    })),
    totalLiters,
    totalSpent,
    avgPricePerLiter: totalLiters > 0 ? round(totalSpent / totalLiters, 3) : null,
    invalidLogIds,
    lastVsAvgPct:
      last && avgKmPerLiter && intervals.length >= 3 ? round(((last.kmPerLiter - avgKmPerLiter) / avgKmPerLiter) * 100, 1) : null,
  };
}

/** Quilometragem percorrida num período, a partir das leituras de odômetro. */
export function distanceInPeriod(readings: Array<{ at: string; odometer: number }>, start: string, end: string): number {
  const sorted = [...readings].sort((a, b) => (a.at < b.at ? -1 : 1));
  const before = sorted.filter((r) => r.at.slice(0, 10) < start).at(-1);
  const inside = sorted.filter((r) => r.at.slice(0, 10) >= start && r.at.slice(0, 10) <= end);
  if (inside.length === 0) return 0;
  const startOdo = before?.odometer ?? inside[0].odometer;
  return round(inside.at(-1)!.odometer - startOdo, 1);
}

/** Preço por litro a partir do total, ou total a partir do preço. */
export function fuelPriceFromTotal(total: number, liters: number): number {
  return liters > 0 ? round(total / liters, 3) : 0;
}
export function fuelTotalFromPrice(pricePerLiter: number, liters: number): number {
  return round(pricePerLiter * liters);
}
