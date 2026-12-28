// Mini-gráfico de evolução de carga (puro, testável com `npm test`).

export type RecentLoad = { date: string; load: number; reps: number | null };

export type TrendPoint = RecentLoad & { x: number; y: number };

/** Posições dos pontos num quadro width×height (com margem), e o resumo da tendência. */
export function trendGeometry(list: RecentLoad[], width: number, height: number, pad = 8) {
  if (!list.length) return null;
  const loads = list.map((p) => p.load);
  const min = Math.min(...loads);
  const max = Math.max(...loads);
  // Sem variação, a linha fica no meio; com pouca variação, não exagera a escala.
  const span = Math.max(max - min, max * 0.1, 1);
  const lo = min - (span - (max - min)) / 2;
  const n = list.length;
  const points: TrendPoint[] = list.map((p, i) => ({
    ...p,
    x: n === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (n - 1),
    y: pad + (1 - (p.load - lo) / span) * (height - pad * 2),
  }));
  const first = list[0].load;
  const last = list[n - 1].load;
  return {
    points,
    min,
    max,
    first,
    last,
    diff: Math.round((last - first) * 10) / 10,
    direction: last > first ? ("up" as const) : last < first ? ("down" as const) : ("flat" as const),
  };
}
