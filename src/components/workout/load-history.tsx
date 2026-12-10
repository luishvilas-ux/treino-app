import "server-only";
import { TrendingUp } from "lucide-react";
import type { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatKg } from "@/lib/utils";

type Supabase = Awaited<ReturnType<typeof createClient>>;

type Session = { date: string; load: number; reps: number | null; sets: number };
export type ExerciseHistory = {
  key: string;
  name: string;
  sessions: Session[]; // mais recente primeiro
  best: Session;
};

/**
 * Histórico de cargas de um aluno, por exercício: em cada treino concluído,
 * a maior carga usada (e as reps dessa série). O RLS garante o acesso.
 */
export async function getLoadHistory(supabase: Supabase, studentId: string): Promise<ExerciseHistory[]> {
  const { data } = await supabase
    .from("set_logs")
    .select("exercise_id, exercise_name, load_kg, reps_done, workout_log_id, log:workout_logs!inner(student_id, finished_at)")
    .eq("log.student_id", studentId)
    .not("log.finished_at", "is", null)
    .eq("completed", true)
    .not("load_kg", "is", null)
    .order("created_at", { ascending: false })
    .limit(5000);

  const byExercise = new Map<string, { name: string; byLog: Map<string, Session> }>();
  for (const row of data ?? []) {
    const log = (Array.isArray(row.log) ? row.log[0] : row.log) as { finished_at: string | null } | null;
    if (!log?.finished_at || row.load_kg === null) continue;
    const key = row.exercise_id ?? row.exercise_name;
    const entry = byExercise.get(key) ?? { name: row.exercise_name, byLog: new Map() };
    const load = Number(row.load_kg);
    const current = entry.byLog.get(row.workout_log_id);
    if (!current) {
      entry.byLog.set(row.workout_log_id, { date: log.finished_at, load, reps: row.reps_done, sets: 1 });
    } else {
      current.sets += 1;
      if (load > current.load || (load === current.load && (row.reps_done ?? 0) > (current.reps ?? 0))) {
        current.load = load;
        current.reps = row.reps_done;
      }
    }
    byExercise.set(key, entry);
  }

  return [...byExercise.entries()]
    .map(([key, { name, byLog }]) => {
      const sessions = [...byLog.values()].sort((a, b) => b.date.localeCompare(a.date));
      const best = sessions.reduce((a, b) => (b.load > a.load ? b : a));
      return { key, name, sessions, best };
    })
    .sort((a, b) => b.sessions[0].date.localeCompare(a.sessions[0].date));
}

function diffLabel(sessions: Session[]) {
  if (sessions.length < 2) return null;
  const diff = sessions[0].load - sessions[sessions.length - 1].load;
  if (diff === 0) return null;
  return `${diff > 0 ? "+" : "−"}${formatKg(Math.abs(diff))} desde o início`;
}

/** Linha da carga máxima por treino (um único série: sem legenda). */
function LoadChart({ sessions }: { sessions: Session[] }) {
  const points = [...sessions].reverse().slice(-20);
  if (points.length < 2) return null;
  const W = 320;
  const H = 96;
  const pad = { l: 8, r: 8, t: 12, b: 12 };
  const loads = points.map((p) => p.load);
  const min = Math.min(...loads);
  const max = Math.max(...loads);
  const span = max - min || 1;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / (points.length - 1);
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.load).toFixed(1)}`).join(" ");

  return (
    <figure className="mt-3">
      <figcaption className="mb-1 text-xs text-zinc-500">Carga máxima por treino (últimos {points.length})</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" role="img" aria-label="Evolução da carga máxima">
        <line x1={pad.l} x2={W - pad.r} y1={y(min)} y2={y(min)} className="stroke-zinc-200" strokeWidth={1} />
        <path d={d} fill="none" className="stroke-brand-600" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.load)} r={4} className="fill-brand-600 stroke-surface" strokeWidth={2}>
              <title>{`${formatDate(p.date)}: ${formatKg(p.load)}${p.reps ? ` × ${p.reps}` : ""}`}</title>
            </circle>
            {/* alvo de toque maior que o ponto */}
            <circle cx={x(i)} cy={y(p.load)} r={12} fill="transparent">
              <title>{`${formatDate(p.date)}: ${formatKg(p.load)}${p.reps ? ` × ${p.reps}` : ""}`}</title>
            </circle>
          </g>
        ))}
      </svg>
      <div className="flex justify-between text-xs text-zinc-500 tabular-nums">
        <span>{formatKg(min)}</span>
        <span>{formatKg(max)}</span>
      </div>
    </figure>
  );
}

export function LoadHistory({ data, emptyText }: { data: ExerciseHistory[]; emptyText: string }) {
  if (!data.length) {
    return (
      <Card className="flex flex-col items-center p-8 text-center">
        <TrendingUp className="mb-3 size-8 text-zinc-300" />
        <p className="text-sm text-zinc-500">{emptyText}</p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {data.map((ex) => {
        const last = ex.sessions[0];
        const diff = diffLabel(ex.sessions);
        return (
          <Card key={ex.key} className="overflow-hidden">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-4 hover:bg-zinc-50">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{ex.name}</p>
                  <p className="text-sm text-zinc-500">
                    Última: <strong className="text-zinc-800">{formatKg(last.load)}</strong>
                    {last.reps ? ` × ${last.reps}` : ""} · {formatDate(last.date)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge tone="success">Recorde {formatKg(ex.best.load)}</Badge>
                  {diff && <span className="text-xs text-zinc-500">{diff}</span>}
                </div>
              </summary>
              <div className="border-t border-zinc-100 px-4 pb-4">
                <LoadChart sessions={ex.sessions} />
                <table className="mt-3 w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-zinc-500">
                      <th className="py-1 font-medium">Data</th>
                      <th className="py-1 font-medium">Maior carga</th>
                      <th className="py-1 text-right font-medium">Séries</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {ex.sessions.slice(0, 15).map((s, i) => (
                      <tr key={i}>
                        <td className="py-1.5 text-zinc-600">{formatDate(s.date)}</td>
                        <td className="py-1.5 font-medium">
                          {formatKg(s.load)}
                          {s.reps ? ` × ${s.reps}` : ""}
                        </td>
                        <td className="py-1.5 text-right text-zinc-600">{s.sets}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Card>
        );
      })}
    </div>
  );
}
