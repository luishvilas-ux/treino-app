import "server-only";
import { cache } from "react";
import Link from "next/link";
import { CalendarRange, ChevronDown, MessageCircle, Trophy, UserX } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { daysAgoIso, formatKg, plural } from "@/lib/utils";
import { whatsappLink } from "@/lib/invite";
import { groupWeekMessage, missYouMessage } from "@/lib/weekly-message";
import { WhatsAppTextButton } from "@/components/trainer/whatsapp-text";

/** A partir de quantos dias sem treinar o aluno aparece como "sumido". */
export const INACTIVE_DAYS = 7;

type StudentWeek = {
  id: string;
  name: string;
  phone: string | null;
  /** Participa do feed (pode ser citado na mensagem para a turma). */
  inFeed: boolean;
  createdAt: string;
  workouts: number;
  lastWorkout: string | null;
  records: { exercise: string; load: number }[];
};

const getWeekData = cache(async (): Promise<StudentWeek[]> => {
  const { supabase, profile } = await requireTrainer();
  const since = daysAgoIso(120);
  const weekAgo = daysAgoIso(7);

  const [{ data: students }, { data: logs }, { data: sets }, { data: members }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, phone, created_at").eq("role", "student").eq("is_active", true).order("full_name"),
    supabase.from("workout_logs").select("student_id, finished_at").not("finished_at", "is", null).order("finished_at", { ascending: false }).limit(5000),
    supabase
      .from("set_logs")
      .select("exercise_id, exercise_name, load_kg, log:workout_logs!inner(student_id, finished_at)")
      .gte("log.finished_at", since)
      .eq("completed", true)
      .not("load_kg", "is", null)
      .limit(10000),
    // Sem a migração 008, vem erro e ninguém é citado pelo nome (só totais).
    supabase.from("feed_members").select("user_id").eq("trainer_id", profile.id),
  ]);
  const inFeed = new Set((members ?? []).map((m) => m.user_id));

  const byStudent = new Map<string, StudentWeek>();
  for (const s of students ?? []) {
    byStudent.set(s.id, {
      id: s.id,
      name: s.full_name,
      phone: s.phone,
      inFeed: inFeed.has(s.id),
      createdAt: s.created_at,
      workouts: 0,
      lastWorkout: null,
      records: [],
    });
  }
  for (const l of logs ?? []) {
    const s = byStudent.get(l.student_id);
    if (!s || !l.finished_at) continue;
    if (!s.lastWorkout) s.lastWorkout = l.finished_at;
    if (l.finished_at >= weekAgo) s.workouts += 1;
  }

  // Recorde da semana: maior carga dos últimos 7 dias acima de tudo que veio antes (últimos 120 dias).
  const best = new Map<string, { name: string; before: number; week: number }>();
  for (const row of sets ?? []) {
    const log = (Array.isArray(row.log) ? row.log[0] : row.log) as { student_id: string; finished_at: string | null } | null;
    if (!log?.finished_at || row.load_kg === null) continue;
    const key = `${log.student_id}|${row.exercise_id ?? row.exercise_name}`;
    const entry = best.get(key) ?? { name: row.exercise_name, before: 0, week: 0 };
    const load = Number(row.load_kg);
    if (log.finished_at >= weekAgo) entry.week = Math.max(entry.week, load);
    else entry.before = Math.max(entry.before, load);
    best.set(key, entry);
  }
  for (const [key, e] of best) {
    if (e.before > 0 && e.week > e.before) {
      byStudent.get(key.split("|")[0])?.records.push({ exercise: e.name, load: e.week });
    }
  }
  return [...byStudent.values()];
});

function daysSince(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/** Alunos ativos sem treinar há INACTIVE_DAYS dias ou mais. */
export async function InactiveStudents() {
  const [data, { profile }] = await Promise.all([getWeekData(), requireTrainer()]);
  const missing = data
    .map((s) => ({ ...s, days: daysSince(s.lastWorkout ?? s.createdAt), never: !s.lastWorkout }))
    .filter((s) => s.days >= INACTIVE_DAYS)
    .sort((a, b) => b.days - a.days);
  if (!missing.length) return null;

  return (
    <Card className="mt-6 border-red-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserX className="size-5 text-red-600" /> Alunos sumidos
        </CardTitle>
        <p className="text-sm text-zinc-500">Sem treinar há {INACTIVE_DAYS} dias ou mais. Que tal mandar uma mensagem?</p>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        <ul className="divide-y divide-zinc-100">
          {missing.map((s) => (
            <li key={s.id} className="flex items-center">
              <Link href={`/treinador/alunos/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-zinc-50 sm:px-5">
                <Avatar name={s.name} id={s.id} size="sm" />
                <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
                <Badge tone="danger" className="shrink-0">
                  {s.never ? `nunca treinou (cadastro há ${s.days} dias)` : `${s.days} dias sem treinar`}
                </Badge>
              </Link>
              <a
                href={whatsappLink(missYouMessage(s.name, s.never ? null : s.days, profile.full_name), s.phone)}
                target="_blank"
                rel="noopener noreferrer"
                className="mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-brand-700 hover:bg-brand-50 sm:mr-3"
                aria-label={`Mandar mensagem no WhatsApp para ${s.name}`}
                title="Mandar mensagem no WhatsApp"
              >
                <MessageCircle className="size-5" />
              </a>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** Quantos treinos cada aluno fez nos últimos 7 dias e quem bateu recorde de carga. */
export async function WeeklySummary() {
  const [data, { profile }] = await Promise.all([getWeekData(), requireTrainer()]);
  if (!data.length) return null;
  const sorted = [...data].sort((a, b) => b.workouts - a.workouts || a.name.localeCompare(b.name));
  const total = data.reduce((n, s) => n + s.workouts, 0);
  // Quem treinou aparece; quem não treinou fica recolhido (os sumidos já têm o próprio aviso).
  const active = sorted.filter((s) => s.workouts > 0);
  const idle = sorted.filter((s) => s.workouts === 0);

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarRange className="size-5 text-brand-600" /> Resumo da semana
        </CardTitle>
        <p className="text-sm text-zinc-500">
          Últimos 7 dias: {plural(total, "treino feito", "treinos feitos")} por {plural(data.filter((s) => s.workouts).length, "aluno", "alunos")}.
        </p>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        <div className="border-b border-zinc-100 px-4 py-3 sm:px-5">
          <WhatsAppTextButton
            label="Mensagem para a turma"
            title="Resumo para a turma"
            text={groupWeekMessage(
              data.map((s) => ({ name: s.name, workouts: s.workouts, records: s.records, public: s.inFeed })),
              { trainerName: profile.full_name },
            )}
          />
        </div>
        <WeekRows rows={active} />
        {idle.length > 0 && (
          <details className="group border-t border-zinc-100">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm text-zinc-500 hover:bg-zinc-50 sm:px-5 [&::-webkit-details-marker]:hidden">
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
              {active.length ? "Sem treino na semana" : "Ver alunos"} ({idle.length})
            </summary>
            <div className="border-t border-zinc-100">
              <WeekRows rows={idle} />
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

function WeekRows({ rows }: { rows: StudentWeek[] }) {
  if (!rows.length) return null;
  return (
    <ul className="divide-y divide-zinc-100">
      {rows.map((s) => (
        <li key={s.id}>
          <Link href={`/treinador/alunos/${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 sm:px-5">
            <Avatar name={s.name} id={s.id} size="sm" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate font-medium">{s.name}</span>
                <Badge tone={s.workouts ? "success" : "neutral"} className="shrink-0">
                  {plural(s.workouts, "treino", "treinos")}
                </Badge>
              </div>
              {s.records.length > 0 && (
                <p className="flex flex-wrap items-center gap-1 text-sm text-amber-700">
                  <Trophy className="size-3.5" /> Recorde:{" "}
                  {s.records
                    .slice(0, 3)
                    .map((r) => `${r.exercise} ${formatKg(r.load)}`)
                    .join(" · ")}
                  {s.records.length > 3 && ` +${s.records.length - 3}`}
                </p>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
