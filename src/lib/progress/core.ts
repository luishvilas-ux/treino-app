/**
 * Recordes, sequências, conquistas e resumo mensal — regras puras, sem banco.
 * Testável com `node --test` (tests/progress.test.mjs): não importe nada com "@/".
 */

/** Uma série concluída, com a data (AAAA-MM-DD, fuso de Brasília) do treino. */
export type SetRow = {
  exerciseId: string | null;
  exerciseName: string;
  load: number | null;
  reps: number | null;
  date: string;
  logId: string;
};

export type RecordEvent = { exerciseId: string; exerciseName: string; load: number; previous: number; date: string };

/** Maior carga de cada exercício. */
export function bestLoads(rows: Pick<SetRow, "exerciseId" | "load">[]) {
  const best = new Map<string, number>();
  for (const r of rows) {
    if (!r.exerciseId || r.load == null || r.load <= 0) continue;
    if (r.load > (best.get(r.exerciseId) ?? 0)) best.set(r.exerciseId, r.load);
  }
  return best;
}

/**
 * Recordes ao longo do tempo: cada vez que a carga de um exercício passa a maior anterior.
 * A primeira vez que o exercício aparece não conta como recorde (não há com o que comparar).
 * Um recorde por exercício por dia (o maior do dia).
 */
export function recordEvents(rows: SetRow[]): RecordEvent[] {
  const byDay = new Map<string, SetRow>(); // exercício+dia → maior série do dia
  for (const r of rows) {
    if (!r.exerciseId || r.load == null || r.load <= 0) continue;
    const k = `${r.exerciseId}|${r.date}`;
    const cur = byDay.get(k);
    if (!cur || (r.load ?? 0) > (cur.load ?? 0)) byDay.set(k, r);
  }
  const days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  const best = new Map<string, number>();
  const out: RecordEvent[] = [];
  for (const r of days) {
    const prev = best.get(r.exerciseId!);
    if (prev !== undefined && r.load! > prev) {
      out.push({ exerciseId: r.exerciseId!, exerciseName: r.exerciseName, load: r.load!, previous: prev, date: r.date });
    }
    if (prev === undefined || r.load! > prev) best.set(r.exerciseId!, r.load!);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Semanas (segunda a domingo)
// ---------------------------------------------------------------------------

const DAY = 86_400_000;
const utc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Segunda-feira da semana de uma data. */
export function weekStart(date: string) {
  const t = utc(date);
  const dow = (new Date(t).getUTCDay() + 6) % 7; // 0 = segunda
  return iso(t - dow * DAY);
}

/**
 * Sequência de semanas seguidas com pelo menos 1 treino.
 * current: termina nesta semana ou na anterior (a semana atual ainda pode ganhar treino).
 */
export function weekStreaks(dates: string[], today: string) {
  const weeks = [...new Set(dates.map(weekStart))].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const w of weeks) {
    run = prev && utc(w) - utc(prev) === 7 * DAY ? run + 1 : 1;
    best = Math.max(best, run);
    prev = w;
  }
  const thisWeek = weekStart(today);
  const lastWeek = iso(utc(thisWeek) - 7 * DAY);
  const current = prev === thisWeek || prev === lastWeek ? run : 0;
  return { current, best, trainedThisWeek: prev === thisWeek };
}

const WEEK_LETTERS = ["S", "T", "Q", "Q", "S", "S", "D"];

/** Os 7 dias (segunda a domingo) da semana de hoje, marcando treinos feitos. */
export function weekDays(dates: string[], today: string) {
  const start = utc(weekStart(today));
  const done = new Set(dates);
  return WEEK_LETTERS.map((letter, i) => {
    const date = iso(start + i * DAY);
    return { date, letter, done: done.has(date), isToday: date === today, isFuture: date > today };
  });
}

// ---------------------------------------------------------------------------
// Conquistas
// ---------------------------------------------------------------------------

export type Achievement = {
  key: string;
  emoji: string;
  title: string;
  description: string;
  earned: boolean;
  /** 0–1, para a barra de progresso das que faltam. */
  progress: number;
};

export function achievements(stats: { workouts: number; bestStreak: number; records: number }): Achievement[] {
  const make = (key: string, emoji: string, title: string, description: string, value: number, goal: number): Achievement => ({
    key,
    emoji,
    title,
    description,
    earned: value >= goal,
    progress: Math.min(1, value / goal),
  });
  return [
    make("first", "🎉", "Primeiro treino", "Registrou o primeiro treino no app", stats.workouts, 1),
    make("w10", "💪", "10 treinos", "10 treinos concluídos", stats.workouts, 10),
    make("w25", "🔥", "25 treinos", "25 treinos concluídos", stats.workouts, 25),
    make("w50", "🏅", "50 treinos", "50 treinos concluídos", stats.workouts, 50),
    make("w100", "🏆", "100 treinos", "100 treinos concluídos", stats.workouts, 100),
    make("s4", "⭐", "Um mês firme", "4 semanas seguidas treinando", stats.bestStreak, 4),
    make("s12", "🌟", "Três meses firme", "12 semanas seguidas treinando", stats.bestStreak, 12),
    make("r1", "📈", "Primeiro recorde", "Superou a própria carga máxima", stats.records, 1),
    make("r10", "🚀", "10 recordes", "10 recordes de carga", stats.records, 10),
  ];
}

// ---------------------------------------------------------------------------
// Resumo do mês
// ---------------------------------------------------------------------------

/** "2026-12" → { start: "2026-12-01", end: "2026-12-31" } */
export function monthRange(month: string) {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const start = `${month}-01`;
  const end = iso(Date.UTC(y, m, 0));
  return { start, end, days: Number(end.slice(8, 10)) };
}

export function shiftMonthStr(month: string, delta: number) {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + delta;
  const d = new Date(Date.UTC(y, m, 1));
  return d.toISOString().slice(0, 7);
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function monthLabel(month: string) {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} de ${month.slice(0, 4)}`;
}

export type WorkoutRow = { id: string; date: string; effort: number | null; minutes: number | null };

export function monthSummary(opts: {
  month: string;
  workouts: WorkoutRow[];
  sets: SetRow[];
  previousMonthWorkouts: number;
  /** Hoje (AAAA-MM-DD): no mês corrente, a média semanal usa só os dias já passados. */
  today?: string;
}) {
  const { start, end, days: monthDays } = monthRange(opts.month);
  const days = opts.today && opts.today >= start && opts.today <= end ? Math.max(7, Number(opts.today.slice(8, 10))) : monthDays;
  const inMonth = (d: string) => d >= start && d <= end;
  const w = opts.workouts.filter((x) => inMonth(x.date));
  const sets = opts.sets.filter((s) => inMonth(s.date));
  const efforts = w.map((x) => x.effort).filter((n): n is number => n != null);
  const minutes = w.map((x) => x.minutes).filter((n): n is number => n != null && n > 0);
  const volume = sets.reduce((sum, s) => sum + (s.load ?? 0) * (s.reps ?? 0), 0);

  // Exercícios mais feitos no mês: carga máxima no primeiro e no último dia em que apareceram.
  const byEx = new Map<string, { name: string; days: Map<string, number> }>();
  for (const s of sets) {
    if (!s.exerciseId || s.load == null) continue;
    const e = byEx.get(s.exerciseId) ?? { name: s.exerciseName, days: new Map() };
    e.days.set(s.date, Math.max(e.days.get(s.date) ?? 0, s.load));
    byEx.set(s.exerciseId, e);
  }
  const topExercises = [...byEx.entries()]
    .map(([id, e]) => {
      const ds = [...e.days.keys()].sort();
      return { id, name: e.name, sessions: ds.length, first: e.days.get(ds[0])!, last: e.days.get(ds[ds.length - 1])! };
    })
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name))
    .slice(0, 5);

  const records = recordEvents(opts.sets.filter((s) => s.date <= end)).filter((r) => inMonth(r.date));

  return {
    workouts: w.length,
    trainingDays: new Set(w.map((x) => x.date)).size,
    perWeek: Math.round((w.length / (days / 7)) * 10) / 10,
    previousMonthWorkouts: opts.previousMonthWorkouts,
    avgEffort: efforts.length ? Math.round((efforts.reduce((a, b) => a + b, 0) / efforts.length) * 10) / 10 : null,
    avgMinutes: minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null,
    volumeKg: Math.round(volume),
    topExercises,
    records,
  };
}
export type MonthSummary = ReturnType<typeof monthSummary>;

// ---------------------------------------------------------------------------
// Painel do mês do professor (todos os alunos juntos)
// ---------------------------------------------------------------------------

export type StudioStudent = { id: string; name: string; active: boolean; createdAt: string };
export type StudioWorkout = { studentId: string; date: string; effort: number | null };

/** Semanas (segunda a domingo) que tocam o mês, recortadas aos dias do mês. */
export function monthWeeks(month: string) {
  const { start, end } = monthRange(month);
  const weeks: { start: string; end: string }[] = [];
  for (let t = utc(weekStart(start)); t <= utc(end); t += 7 * DAY) {
    const s = iso(Math.max(t, utc(start)));
    const e = iso(Math.min(t + 6 * DAY, utc(end)));
    weeks.push({ start: s, end: e });
  }
  return weeks;
}

export function studioMonth(opts: {
  month: string;
  today: string;
  students: StudioStudent[];
  /** Treinos concluídos (de qualquer época: o mês e o "último treino" saem daqui). */
  workouts: StudioWorkout[];
}) {
  const { start, end } = monthRange(opts.month);
  const prev = monthRange(
    new Date(Date.UTC(Number(opts.month.slice(0, 4)), Number(opts.month.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7),
  );
  const inMonth = opts.workouts.filter((w) => w.date >= start && w.date <= end);
  const prevCount = opts.workouts.filter((w) => w.date >= prev.start && w.date <= prev.end).length;
  const active = opts.students.filter((s) => s.active);

  const byStudent = new Map<string, number>();
  for (const w of inMonth) byStudent.set(w.studentId, (byStudent.get(w.studentId) ?? 0) + 1);
  const lastDate = new Map<string, string>();
  for (const w of opts.workouts) {
    if (w.date > end) continue;
    if (!lastDate.has(w.studentId) || w.date > lastDate.get(w.studentId)!) lastDate.set(w.studentId, w.date);
  }

  const efforts = inMonth.map((w) => w.effort).filter((n): n is number => n != null);
  const nameOf = new Map(opts.students.map((s) => [s.id, s.name]));
  const ranking = [...byStudent.entries()]
    .map(([id, count]) => ({ id, name: nameOf.get(id) ?? "Aluno", count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 5);

  // Ativos que não treinaram no mês (cadastrados antes do fim do mês), quem sumiu há mais tempo primeiro.
  const missing = active
    .filter((s) => !byStudent.has(s.id) && s.createdAt.slice(0, 10) <= end)
    .map((s) => ({ id: s.id, name: s.name, lastDate: lastDate.get(s.id) ?? null }))
    .sort((a, b) => (a.lastDate ?? "").localeCompare(b.lastDate ?? "") || a.name.localeCompare(b.name));

  const weeks = monthWeeks(opts.month).map((w) => ({
    ...w,
    count: inMonth.filter((x) => x.date >= w.start && x.date <= w.end).length,
    future: w.start > opts.today,
  }));

  const trained = byStudent.size;
  return {
    workouts: inMonth.length,
    previousMonthWorkouts: prevCount,
    activeStudents: active.length,
    studentsWhoTrained: trained,
    avgPerStudent: trained ? Math.round((inMonth.length / trained) * 10) / 10 : 0,
    avgEffort: efforts.length ? Math.round((efforts.reduce((a, b) => a + b, 0) / efforts.length) * 10) / 10 : null,
    newStudents: opts.students.filter((s) => s.createdAt.slice(0, 10) >= start && s.createdAt.slice(0, 10) <= end).length,
    ranking,
    missing,
    weeks,
  };
}
export type StudioMonth = ReturnType<typeof studioMonth>;
