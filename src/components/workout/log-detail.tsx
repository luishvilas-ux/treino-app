import "server-only";
import { notFound } from "next/navigation";
import { Clock, Dumbbell, Gauge, MessageSquare, Weight } from "lucide-react";
import type { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn, formatDateTime, formatDuration, formatKg } from "@/lib/utils";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Carrega um treino registrado (com as séries). O RLS garante o acesso:
 * o aluno só vê os próprios e o treinador só os dos seus alunos.
 */
export async function getLogDetail(supabase: Supabase, logId: string) {
  const [{ data: log }, { data: sets }] = await Promise.all([
    supabase
      .from("workout_logs")
      .select("id, student_id, session_name, started_at, finished_at, perceived_effort, comment, plan:workout_plans(name)")
      .eq("id", logId)
      .maybeSingle(),
    supabase
      .from("set_logs")
      .select(
        "id, session_exercise_id, exercise_name, set_number, load_kg, reps_done, completed, created_at, session_exercise:session_exercises(position)",
      )
      .eq("workout_log_id", logId)
      .order("created_at"),
  ]);
  if (!log) notFound();

  // Agrupa por exercício, na ordem da ficha (ou na ordem em que foram feitos).
  const groups = new Map<string, { name: string; position: number; sets: NonNullable<typeof sets> }>();
  (sets ?? []).forEach((s, i) => {
    const key = s.session_exercise_id ?? s.exercise_name;
    const se = s.session_exercise as { position: number } | { position: number }[] | null;
    const position = (Array.isArray(se) ? se[0]?.position : se?.position) ?? 1000 + i;
    const g = groups.get(key) ?? { name: s.exercise_name || "Exercício", position, sets: [] };
    g.sets.push(s);
    groups.set(key, g);
  });
  const exercises = [...groups.values()]
    .sort((a, b) => a.position - b.position)
    .map((g) => ({ ...g, sets: g.sets.sort((a, b) => a.set_number - b.set_number) }));

  const done = (sets ?? []).filter((s) => s.completed);
  const volume = done.reduce((sum, s) => sum + Number(s.load_kg ?? 0) * (s.reps_done ?? 0), 0);
  const plan = log.plan as { name: string } | { name: string }[] | null;
  const planName = Array.isArray(plan) ? plan[0]?.name : plan?.name;

  return { log, planName: planName ?? null, exercises, doneSets: done.length, volume };
}

export type LogDetailData = Awaited<ReturnType<typeof getLogDetail>>;

function effortTone(n: number) {
  return n >= 9 ? "danger" : n >= 7 ? "warning" : "success";
}

export function LogDetail({ data }: { data: LogDetailData }) {
  const { log, planName, exercises, doneSets, volume } = data;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">{log.session_name || "Treino"}</h1>
        <p className="text-sm text-zinc-500">
          {formatDateTime(log.started_at)}
          {planName ? ` · ${planName}` : ""}
        </p>
        {!log.finished_at && (
          <Badge tone="warning" className="mt-2">
            Não finalizado
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={<Clock />} label="Duração" value={formatDuration(log.started_at, log.finished_at) || "—"} />
        <Stat icon={<Dumbbell />} label="Séries feitas" value={String(doneSets)} />
        <Stat icon={<Weight />} label="Volume" value={volume ? formatKg(Math.round(volume))! : "—"} />
        <Stat
          icon={<Gauge />}
          label="Esforço"
          value={log.perceived_effort ? `${log.perceived_effort}/10` : "—"}
          tone={log.perceived_effort ? effortTone(log.perceived_effort) : undefined}
        />
      </div>

      {log.comment && (
        <Card className="flex gap-3 p-4">
          <MessageSquare className="mt-0.5 size-4 shrink-0 text-zinc-400" />
          <p className="text-sm whitespace-pre-line text-zinc-700">{log.comment}</p>
        </Card>
      )}

      {exercises.length === 0 ? (
        <Card className="p-6 text-center text-sm text-zinc-500">Nenhuma série registrada neste treino.</Card>
      ) : (
        <div className="space-y-3">
          {exercises.map((ex, i) => (
            <Card key={i} className="p-4">
              <h2 className="font-semibold">{ex.name}</h2>
              <div className="mt-2 divide-y divide-zinc-100">
                {ex.sets.map((s) => (
                  <div key={s.id} className={cn("flex items-center gap-3 py-1.5 text-sm", !s.completed && "text-zinc-400")}>
                    <span className="w-14 text-zinc-500">Série {s.set_number}</span>
                    <span className="flex-1 font-medium tabular-nums">
                      {s.load_kg !== null ? formatKg(s.load_kg) : "Sem carga"}
                      {s.reps_done !== null ? ` × ${s.reps_done}` : ""}
                    </span>
                    {!s.completed && <span className="text-xs">não feita</span>}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: "success" | "warning" | "danger";
}) {
  return (
    <Card className="p-3">
      <div className="flex items-center gap-1.5 text-xs text-zinc-500 [&_svg]:size-3.5">
        {icon}
        {label}
      </div>
      <p
        className={cn(
          "mt-1 text-lg font-bold tabular-nums",
          tone === "danger" && "text-red-600",
          tone === "warning" && "text-amber-600",
          tone === "success" && "text-brand-700",
        )}
      >
        {value}
      </p>
    </Card>
  );
}
