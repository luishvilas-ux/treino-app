/**
 * Ajuste automático de carga a partir do último treino de um exercício.
 * Regras puras, sem banco (testadas em tests/load-advice.test.mjs): não importe nada com "@/".
 *
 * - up:   fez TODAS as séries prescritas na carga máxima, chegando ao topo da faixa de
 *         repetições, e o esforço do treino não foi alto (RPE ≤ 8) → subir um degrau.
 * - down: na carga máxima, todas as séries ficaram abaixo do mínimo de repetições, com
 *         esforço muito alto (RPE ≥ 9) ou faltando 2+ reps em média → baixar um degrau.
 * - hold: metade ou mais das séries na carga máxima ficou abaixo do mínimo → manter.
 * - null: dentro da faixa → seguir normalmente (sem aviso).
 */

export type LoadAdvice = { kind: "up" | "hold" | "down"; from: number; to: number; reps: number };

export type PastSet = { load: number | null; reps: number | null; completed: boolean };

/** Degrau de ajuste conforme a carga (halteres leves sobem pouco; barras e máquinas, mais). */
export function loadStep(load: number) {
  if (load < 12) return 1;
  if (load < 60) return 2;
  return 5;
}

export function loadAdvice(opts: {
  sets: PastSet[];
  prescribedSets: number;
  repsMin: number;
  repsMax: number | null;
  rpe: number | null;
}): LoadAdvice | null {
  const done = opts.sets.filter((s) => s.completed && s.load != null && s.load > 0);
  if (!done.length) return null;
  const top = Math.max(...done.map((s) => s.load!));
  const atTop = done.filter((s) => s.load === top);
  const target = opts.repsMax ?? opts.repsMin;
  const reps = (s: PastSet) => s.reps ?? 0;

  if (
    done.length >= opts.prescribedSets &&
    atTop.length >= opts.prescribedSets &&
    atTop.every((s) => reps(s) >= target) &&
    (opts.rpe == null || opts.rpe <= 8)
  ) {
    return { kind: "up", from: top, to: top + loadStep(top), reps: target };
  }

  const below = atTop.filter((s) => s.reps != null && reps(s) < opts.repsMin);
  if (!below.length) return null;
  const shortfall = below.reduce((sum, s) => sum + (opts.repsMin - reps(s)), 0) / below.length;
  if (below.length === atTop.length && atTop.length >= 2 && ((opts.rpe != null && opts.rpe >= 9) || shortfall >= 2)) {
    const to = Math.max(0, top - loadStep(top));
    if (to > 0) return { kind: "down", from: top, to, reps: opts.repsMin };
  }
  if (below.length * 2 >= atTop.length) return { kind: "hold", from: top, to: top, reps: opts.repsMin };
  return null;
}
