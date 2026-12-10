import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, MessageCircle, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { PrintButton } from "@/components/plan/print-button";
import { PROGRESS } from "@/lib/feedback/core";
import { monthLabel, shiftMonthStr } from "@/lib/progress/core";
import type { MonthlyReport, ReportAssessment } from "@/lib/progress/data";
import { cn, formatDate, formatKg, plural } from "@/lib/utils";

/** "?mes=AAAA-MM" válido e não futuro; senão, o mês atual. */
export function parseMonth(value: string | string[] | undefined, currentMonth: string) {
  const v = Array.isArray(value) ? value[0] : value;
  if (!v || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v) || v > currentMonth || v < "2020-01") return currentMonth;
  return v;
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const num = (n: number, digits = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: digits });

function whatsappUrl(text: string, phone?: string | null) {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits && digits.length <= 11) digits = `55${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

type BodyDiff = { label: string; unit: string; now: number; before: number | null; lowerIsBetter: boolean };
function bodyDiffs(a: ReportAssessment[]): BodyDiff[] {
  const [now, before] = a;
  if (!now) return [];
  const rows: BodyDiff[] = [];
  const add = (label: string, unit: string, key: "weight_kg" | "body_fat_pct" | "waist_cm") => {
    const v = now[key];
    if (v == null) return;
    rows.push({ label, unit, now: Number(v), before: before?.[key] == null ? null : Number(before[key]), lowerIsBetter: key !== "weight_kg" });
  };
  add("Peso", "kg", "weight_kg");
  add("Gordura", "%", "body_fat_pct");
  add("Cintura", "cm", "waist_cm");
  return rows;
}

/** Texto para compartilhar. Nunca inclui dados de dor ou saúde. */
function shareText(r: MonthlyReport, month: string, firstName: string) {
  const s = r.summary;
  const lines = [
    `📊 Relatório de ${monthLabel(month)} — ${firstName}`,
    "",
    `🏋️ ${plural(s.workouts, "treino concluído", "treinos concluídos")} (${num(s.perWeek)} por semana)`,
  ];
  if (s.previousMonthWorkouts > 0) lines.push(`   No mês anterior: ${s.previousMonthWorkouts}`);
  if (s.avgMinutes) lines.push(`⏱️ Duração média: ${s.avgMinutes} min`);
  if (s.avgEffort) lines.push(`💥 Esforço médio: ${num(s.avgEffort)}/10`);
  if (s.records.length) {
    lines.push("", `🏆 ${plural(s.records.length, "recorde", "recordes")} de carga:`);
    for (const rec of s.records.slice(0, 5)) lines.push(`• ${rec.exerciseName}: ${formatKg(rec.previous)} → ${formatKg(rec.load)}`);
  }
  if (s.topExercises.length) {
    lines.push("", "📈 Principais exercícios:");
    for (const e of s.topExercises) lines.push(`• ${e.name}: ${e.first === e.last ? formatKg(e.last) : `${formatKg(e.first)} → ${formatKg(e.last)}`}`);
  }
  const body = bodyDiffs(r.assessments);
  if (body.length) {
    lines.push("", `📏 Avaliação de ${formatDate(r.assessments[0].measured_on)}:`);
    for (const b of body) lines.push(`• ${b.label}: ${num(b.now)} ${b.unit}${b.before != null ? ` (antes ${num(b.before)} ${b.unit})` : ""}`);
  }
  lines.push("", "Bora para o próximo mês! 💪");
  return lines.join("\n");
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <Card className="p-3 print:border-zinc-300">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-2xl font-bold tabular-nums text-zinc-900">{value}</p>
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
    </Card>
  );
}

export function MonthlyReportView({
  report,
  month,
  currentMonth,
  basePath,
  studentName,
  phone,
  shareLabel,
}: {
  report: MonthlyReport;
  month: string;
  currentMonth: string;
  basePath: string;
  studentName: string;
  /** Telefone do aluno (lado do professor): abre a conversa direto com ele. */
  phone?: string | null;
  shareLabel: string;
}) {
  const s = report.summary;
  const prevMonth = shiftMonthStr(month, -1);
  const nextMonth = shiftMonthStr(month, 1);
  const firstName = studentName.split(" ")[0] || studentName;
  const diff = s.workouts - s.previousMonthWorkouts;
  const body = bodyDiffs(report.assessments);
  const progressLabel = (v: string | null) => PROGRESS.find((p) => p.value === v);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href={`${basePath}?mes=${prevMonth}`} className={buttonVariants({ variant: "ghost", size: "sm", className: "shrink-0" })} aria-label="Mês anterior">
          <ChevronLeft /> {monthLabel(prevMonth).slice(0, 3)}
        </Link>
        <p className="min-w-0 flex-1 text-center font-semibold">{capitalize(monthLabel(month))}</p>
        {month < currentMonth ? (
          <Link href={`${basePath}?mes=${nextMonth}`} className={buttonVariants({ variant: "ghost", size: "sm", className: "shrink-0" })} aria-label="Próximo mês">
            {monthLabel(nextMonth).slice(0, 3)} <ChevronRight />
          </Link>
        ) : (
          <span className="w-16 shrink-0" />
        )}
      </div>
      <h2 className="hidden text-xl font-bold print:block">
        Relatório de {monthLabel(month)} — {studentName}
      </h2>

      {s.workouts === 0 && s.records.length === 0 ? (
        <Card className="p-6 text-center text-sm text-zinc-500">
          {report.hasAnyData ? "Nenhum treino concluído neste mês." : "Ainda não há treinos concluídos para montar o relatório."}
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Treinos"
              value={s.workouts}
              hint={
                s.previousMonthWorkouts > 0 || diff !== 0 ? (
                  <span className={cn(diff > 0 && "text-brand-700", diff < 0 && "text-amber-700")}>
                    {diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : "igual"} vs. mês anterior
                  </span>
                ) : undefined
              }
            />
            <Stat label="Por semana" value={num(s.perWeek)} hint={plural(s.trainingDays, "dia treinado", "dias treinados")} />
            <Stat label="Duração média" value={s.avgMinutes ? `${s.avgMinutes} min` : "—"} />
            <Stat label="Esforço médio" value={s.avgEffort ? `${num(s.avgEffort)}/10` : "—"} />
          </div>
          {s.volumeKg > 0 && (
            <p className="text-sm text-zinc-500">
              Volume total levantado no mês: <strong className="text-zinc-800">{s.volumeKg.toLocaleString("pt-BR")} kg</strong> (carga × repetições).
            </p>
          )}

          <section className="flex flex-col gap-2">
            <h3 className="font-semibold">Recordes do mês</h3>
            {s.records.length === 0 ? (
              <Card className="p-4 text-sm text-zinc-500">Nenhum recorde de carga neste mês.</Card>
            ) : (
              <Card className="divide-y divide-zinc-100">
                {s.records.map((r) => (
                  <div key={`${r.exerciseId}-${r.date}`} className="flex items-center gap-3 px-4 py-2.5">
                    <Trophy className="size-4 shrink-0 text-amber-500" />
                    <p className="min-w-0 flex-1 truncate">{r.exerciseName}</p>
                    <p className="text-sm tabular-nums text-zinc-500">
                      {formatKg(r.previous)} → <strong className="text-brand-700">{formatKg(r.load)}</strong>
                    </p>
                  </div>
                ))}
              </Card>
            )}
          </section>

          {s.topExercises.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="font-semibold">Exercícios mais feitos</h3>
              <Card className="divide-y divide-zinc-100">
                {s.topExercises.map((e) => (
                  <div key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{e.name}</p>
                      <p className="text-xs text-zinc-500">{plural(e.sessions, "treino", "treinos")}</p>
                    </div>
                    <p className="text-sm tabular-nums text-zinc-600">
                      {e.first === e.last ? formatKg(e.last) : `${formatKg(e.first)} → ${formatKg(e.last)}`}
                    </p>
                  </div>
                ))}
              </Card>
            </section>
          )}
        </>
      )}

      {body.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Última avaliação física</h3>
          <Card className="p-4">
            <p className="mb-2 text-sm text-zinc-500">
              {formatDate(report.assessments[0].measured_on)}
              {report.assessments[1] && ` · comparada com ${formatDate(report.assessments[1].measured_on)}`}
            </p>
            <div className="grid grid-cols-3 gap-3">
              {body.map((b) => {
                const d = b.before == null ? 0 : Math.round((b.now - b.before) * 10) / 10;
                return (
                  <div key={b.label}>
                    <p className="text-xs text-zinc-500">{b.label}</p>
                    <p className="text-lg font-semibold tabular-nums">
                      {num(b.now)} <span className="text-sm font-normal">{b.unit}</span>
                    </p>
                    {d !== 0 && (
                      <p className="inline-flex items-center text-xs text-zinc-600">
                        {d > 0 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
                        {num(Math.abs(d))} {b.unit}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </section>
      )}

      {report.feedbacks.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Feedback do ciclo</h3>
          <Card className="divide-y divide-zinc-100">
            {report.feedbacks.map((f, i) => {
              const p = progressLabel(f.progress);
              return (
                <div key={`${f.submitted_at}-${i}`} className="px-4 py-2.5 text-sm">
                  <p className="font-medium">{f.plan_name}</p>
                  <p className="text-zinc-600">
                    {f.satisfaction != null && <>Satisfação {f.satisfaction}/5</>}
                    {f.satisfaction != null && p && " · "}
                    {p && (
                      <>
                        Evolução percebida: {p.emoji} {p.label}
                      </>
                    )}
                  </p>
                </div>
              );
            })}
          </Card>
        </section>
      )}

      <div className="flex flex-wrap gap-2 print:hidden">
        <a
          href={whatsappUrl(shareText(report, month, firstName), phone)}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "outline" })}
        >
          <MessageCircle /> {shareLabel}
        </a>
        <PrintButton />
      </div>
    </div>
  );
}
