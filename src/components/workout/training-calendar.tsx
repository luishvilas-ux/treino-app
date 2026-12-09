import { CalendarCheck, Flame } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn, plural, todayBR } from "@/lib/utils";

const brDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
/** Data (AAAA-MM-DD) no fuso de Brasília. */
export const toBRDate = (iso: string) => brDate.format(new Date(iso));

const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const dayMs = 86_400_000;
const utc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Segunda-feira da semana (para contar semanas seguidas). */
const weekStart = (ms: number) => ms - ((new Date(ms).getUTCDay() + 6) % 7) * dayMs;

export function trainingStats(dates: Set<string>) {
  const today = utc(todayBR());
  // Dias seguidos: conta para trás a partir de hoje (ou de ontem, se ainda não treinou hoje).
  let cursor = dates.has(fmt(today)) ? today : today - dayMs;
  let days = 0;
  while (dates.has(fmt(cursor))) {
    days += 1;
    cursor -= dayMs;
  }
  // Semanas seguidas com pelo menos 1 treino (a semana atual conta se já tiver treino).
  const weeks = new Set([...dates].map((d) => weekStart(utc(d))));
  let w = weekStart(today);
  if (!weeks.has(w)) w -= 7 * dayMs;
  let weekStreak = 0;
  while (weeks.has(w)) {
    weekStreak += 1;
    w -= 7 * dayMs;
  }
  const month = todayBR().slice(0, 7);
  const thisMonth = [...dates].filter((d) => d.startsWith(month)).length;
  return { days, weekStreak, thisMonth };
}

function Month({ year, month, dates }: { year: number; month: number; dates: Set<string> }) {
  const first = Date.UTC(year, month, 1);
  const total = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const offset = new Date(first).getUTCDay();
  const today = todayBR();
  const count = Array.from({ length: total }, (_, i) => fmt(first + i * dayMs)).filter((d) => dates.has(d)).length;
  return (
    <div>
      <p className="mb-2 flex items-baseline justify-between text-sm font-semibold">
        {MONTHS[month]} {year}
        <span className="text-xs font-normal text-zinc-500">{plural(count, "dia", "dias")}</span>
      </p>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="pb-1 font-medium text-zinc-400">
            {w}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length: total }, (_, i) => {
          const d = fmt(first + i * dayMs);
          const done = dates.has(d);
          return (
            <span
              key={d}
              title={done ? "Treinou" : undefined}
              className={cn(
                "flex h-8 items-center justify-center rounded-md tabular-nums",
                done ? "bg-brand-600 font-semibold text-white" : "bg-zinc-50 text-zinc-500",
                d === today && !done && "ring-1 ring-zinc-400",
                d > today && "opacity-40",
              )}
            >
              {i + 1}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Calendário dos últimos meses com os dias treinados + sequências. */
export function TrainingCalendar({ finishedAt, months = 2 }: { finishedAt: string[]; months?: number }) {
  const dates = new Set(finishedAt.map(toBRDate));
  const { days, weekStreak, thisMonth } = trainingStats(dates);
  const [y, m] = todayBR().split("-").map(Number);
  const list = Array.from({ length: months }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });

  return (
    <Card className="p-4">
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-zinc-50 p-2">
          <p className="text-xl font-bold tabular-nums">{thisMonth}</p>
          <p className="text-xs text-zinc-500">treinos no mês</p>
        </div>
        <div className="rounded-lg bg-zinc-50 p-2">
          <p className="flex items-center justify-center gap-1 text-xl font-bold tabular-nums">
            {days > 1 && <Flame className="size-4 text-orange-500" />}
            {days}
          </p>
          <p className="text-xs text-zinc-500">{days === 1 ? "dia seguido" : "dias seguidos"}</p>
        </div>
        <div className="rounded-lg bg-zinc-50 p-2">
          <p className="flex items-center justify-center gap-1 text-xl font-bold tabular-nums">
            {weekStreak > 1 && <CalendarCheck className="size-4 text-brand-600" />}
            {weekStreak}
          </p>
          <p className="text-xs text-zinc-500">{weekStreak === 1 ? "semana seguida" : "semanas seguidas"}</p>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {list.map((mo) => (
          <Month key={`${mo.year}-${mo.month}`} {...mo} dates={dates} />
        ))}
      </div>
    </Card>
  );
}
