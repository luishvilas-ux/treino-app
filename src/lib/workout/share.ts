// Resumo de um treino para a imagem/texto de compartilhar (puro, testável com `npm test`).
// Só entra o que a pessoa fez no treino: nada de dores, observações ou esforço.

export type ShareSet = {
  exercise_id: string | null;
  exercise_name: string;
  load_kg: number | null;
  reps_done: number | null;
  completed: boolean;
};

export type ShareSummary = {
  exercises: { name: string; best: string; record: boolean }[];
  sets: number;
  volumeKg: number;
  records: number;
};

function kg(n: number) {
  return `${Number.isInteger(n) ? n : n.toFixed(1).replace(".", ",")} kg`;
}

/** Agrupa as séries feitas por exercício (na ordem em que apareceram) e marca recordes. */
export function summarizeForShare(sets: ShareSet[], previousBest: Map<string, number>): ShareSummary {
  const done = sets.filter((s) => s.completed);
  const groups = new Map<string, { id: string | null; name: string; load: number; reps: number | null }>();
  for (const s of done) {
    const key = s.exercise_id ?? s.exercise_name;
    const load = Number(s.load_kg ?? 0);
    const g = groups.get(key);
    if (!g) groups.set(key, { id: s.exercise_id, name: s.exercise_name || "Exercício", load, reps: s.reps_done });
    else if (load > g.load || (load === g.load && (s.reps_done ?? 0) > (g.reps ?? 0))) {
      g.load = load;
      g.reps = s.reps_done;
    }
  }
  const exercises = [...groups.values()].map((g) => {
    const prev = g.id ? previousBest.get(g.id) : undefined;
    const record = g.load > 0 && prev !== undefined && g.load > prev;
    const reps = g.reps != null ? ` × ${g.reps}` : "";
    const best = g.load > 0 ? `${kg(g.load)}${reps}` : g.reps != null ? `${g.reps} reps` : "feito";
    return { name: g.name, best, record };
  });
  const volumeKg = Math.round(done.reduce((sum, s) => sum + Number(s.load_kg ?? 0) * (s.reps_done ?? 0), 0));
  return { exercises, sets: done.length, volumeKg, records: exercises.filter((e) => e.record).length };
}

export function formatMinutes(min: number) {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
}

/** Texto que acompanha a imagem (ou vai sozinho no WhatsApp). */
export function shareText(opts: { sessionName: string; minutes: number | null; sets: number; records: number; siteUrl?: string }) {
  const parts = [`Treino ${opts.sessionName || ""} concluído! 💪`.replace("Treino  ", "Treino ")];
  const facts = [
    opts.minutes ? formatMinutes(opts.minutes) : null,
    opts.sets ? `${opts.sets} ${opts.sets === 1 ? "série" : "séries"}` : null,
    opts.records ? `${opts.records} ${opts.records === 1 ? "recorde" : "recordes"} 🏆` : null,
  ].filter(Boolean);
  if (facts.length) parts.push(facts.join(" · "));
  if (opts.siteUrl) parts.push(opts.siteUrl);
  return parts.join("\n");
}
