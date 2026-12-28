// Metas e desafios: cálculo do progresso (puro, testável com `npm test`).

export type GoalInput = {
  id: string;
  kind: "weekly_workouts" | "exercise_load";
  target: number;
  exercise_id: string | null;
  exercise_name: string | null;
};

export type GoalProgress = {
  id: string;
  title: string;
  /** Texto curto do anel ("2/3", "55 kg"). */
  value: string;
  detail: string;
  current: number;
  target: number;
  /** 0 a 1. */
  ratio: number;
  done: boolean;
};

const kg = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1).replace(".", ",")} kg`;

/**
 * weekCount: treinos concluídos nesta semana (segunda a domingo).
 * bestLoads: maior carga já feita em cada exercício (por id).
 */
export function goalProgress(goal: GoalInput, ctx: { weekCount: number; bestLoads: Map<string, number> }): GoalProgress {
  const target = Number(goal.target);
  if (goal.kind === "weekly_workouts") {
    const current = ctx.weekCount;
    const done = current >= target;
    const left = Math.max(0, target - current);
    return {
      id: goal.id,
      title: `Treinar ${target}× por semana`,
      value: `${Math.min(current, 99)}/${target}`,
      detail: done ? "Meta da semana batida! 🎉" : `Falta${left === 1 ? "" : "m"} ${left} ${left === 1 ? "treino" : "treinos"} nesta semana`,
      current,
      target,
      ratio: Math.min(1, current / target),
      done,
    };
  }
  const current = (goal.exercise_id && ctx.bestLoads.get(goal.exercise_id)) || 0;
  const done = current >= target;
  const name = goal.exercise_name ?? "Exercício";
  return {
    id: goal.id,
    title: `${name}: ${kg(target)}`,
    value: current ? kg(current) : "—",
    detail: done
      ? "Meta alcançada! 🏆"
      : current
        ? `Seu melhor: ${kg(current)} · faltam ${kg(Math.round((target - current) * 10) / 10)}`
        : "Ainda sem carga registrada",
    current,
    target,
    ratio: Math.min(1, current / target),
    done,
  };
}

/** Desafio: progresso de uma pessoa e quantos dias faltam (datas AAAA-MM-DD, fuso de Brasília). */
export function challengeStatus(ch: { target: number; starts_on: string; ends_on: string }, workouts: number, today: string) {
  const day = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const daysLeft = Math.round((day(ch.ends_on) - day(today)) / 86_400_000);
  const state = today < ch.starts_on ? ("soon" as const) : daysLeft < 0 ? ("ended" as const) : ("running" as const);
  return {
    state,
    daysLeft: Math.max(0, daysLeft),
    ratio: Math.min(1, workouts / ch.target),
    done: workouts >= ch.target,
    left: Math.max(0, ch.target - workouts),
  };
}
