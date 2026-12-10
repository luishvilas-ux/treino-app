import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AlertTriangle, ArrowRight, ChevronRight, MessageSquareHeart, Ruler } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { OrdinalChart } from "@/components/feedback/ordinal-chart";
import { Stars } from "@/components/feedback/answers-view";
import {
  ADHERENCE,
  colorStatus,
  COLOR_STATUS,
  GOALS,
  INTENSITY,
  labelOf,
  labelsOf,
  PROGRESS,
  SESSION_TIME,
  type StoredAnswers,
} from "@/lib/feedback/core";
import { readAnswers } from "@/lib/feedback/data";
import { formatDate, formatKg } from "@/lib/utils";
import { requestFeedback } from "@/app/treinador/feedbacks/actions";

export const metadata: Metadata = { title: "Feedback e Evolução" };

export default function StudentFeedbackHistoryPage({ params }: PageProps<"/treinador/alunos/[id]/feedback">) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Content params={params} />
    </Suspense>
  );
}

// Níveis do mais baixo ao mais alto (para os gráficos).
const ADH_LEVELS = ["few", "half", "most", "all"] as const;
const PROG_LEVELS = ["none", "little", "moderate", "a_lot"] as const;
const INT_LEVELS = ["very_light", "light", "right", "hard", "too_hard"] as const;
const idx = (list: readonly string[], v: string | null | undefined) => (v ? Math.max(list.indexOf(v), -1) : -1);

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireTrainer();

  const { data: student } = await supabase.from("profiles").select("id, full_name").eq("id", id).eq("role", "student").maybeSingle();
  if (!student) notFound();

  const [{ data: feedbacks, error }, { data: plans }, { data: assessments }] = await Promise.all([
    supabase.from("plan_feedbacks").select("*").eq("student_id", id).order("created_at", { ascending: true }),
    supabase
      .from("workout_plans")
      .select("id, name, is_active, end_date, created_at")
      .eq("student_id", id)
      .eq("is_template", false)
      .order("created_at", { ascending: false }),
    supabase
      .from("body_assessments")
      .select("id, measured_on, weight_kg, body_fat_pct, waist_cm")
      .eq("student_id", id)
      .order("measured_on", { ascending: false })
      .limit(2),
  ]);

  const header = (
    <PageHeader
      backHref={`/treinador/alunos/${id}`}
      backLabel={student.full_name}
      title="Feedback e Evolução"
      description="O que o aluno relatou em cada ciclo (autodeclarado), separado das medidas da avaliação física."
    />
  );
  if (error) {
    return (
      <>
        {header}
        <Card className="p-6 text-sm text-zinc-600">
          Rode <code>supabase/migrations/004_feedback.sql</code> no SQL Editor do Supabase para ativar este módulo.
        </Card>
      </>
    );
  }

  const planName = new Map((plans ?? []).map((p) => [p.id, p.name]));
  const all = (feedbacks ?? []).map((f) => ({ f, a: readAnswers(f) }));
  const answered = all
    .filter(({ f }) => ["submitted", "analyzed", "used"].includes(f.status))
    .sort((x, y) => (x.f.plan_end_date ?? x.f.created_at).localeCompare(y.f.plan_end_date ?? y.f.created_at));
  const last12 = answered.slice(-12);
  const pts = last12.map(({ f }, i) => ({ f, label: `C${answered.length - last12.length + i + 1}` }));
  const [prev, last] = answered.slice(-2).length === 2 ? answered.slice(-2) : [null, answered.at(-1) ?? null];
  const activeWithout = (plans ?? []).filter((p) => p.is_active && !all.some(({ f }) => f.plan_id === p.id));
  const renewals = all.filter(({ f }) => f.next_plan_id);

  return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        {activeWithout.length > 0 && (
          <Card className="flex flex-col gap-2 p-4">
            <p className="text-sm font-medium">Pedir feedback agora</p>
            {activeWithout.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {p.name}
                  {p.end_date && <span className="text-zinc-500"> · termina {formatDate(p.end_date)}</span>}
                </span>
                <ActionForm action={requestFeedback.bind(null, p.id)}>
                  <SubmitButton size="sm" variant="outline">
                    <MessageSquareHeart /> Solicitar feedback
                  </SubmitButton>
                </ActionForm>
              </div>
            ))}
          </Card>
        )}

        {answered.length === 0 ? (
          <Card className="flex flex-col items-center p-8 text-center">
            <MessageSquareHeart className="mb-3 size-8 text-zinc-300" />
            <p className="font-medium">Nenhum feedback enviado ainda</p>
            <p className="mt-1 max-w-sm text-sm text-zinc-500">
              Quando o aluno responder a avaliação de um ciclo, a evolução aparece aqui.
            </p>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Evolução por ciclo</CardTitle>
                <Badge>Autodeclarado</Badge>
              </CardHeader>
              <CardContent className="grid gap-6 md:grid-cols-2">
                <OrdinalChart
                  title="Satisfação"
                  levels={["1 ★", "2 ★", "3 ★", "4 ★", "5 ★"]}
                  points={pts.map(({ f, label }) => ({ label, index: f.satisfaction ? f.satisfaction - 1 : null }))}
                />
                <OrdinalChart
                  title="Evolução percebida"
                  levels={PROG_LEVELS.map((v) => labelOf(PROGRESS, v))}
                  points={pts.map(({ f, label }) => ({ label, index: nul(idx(PROG_LEVELS, f.progress)) }))}
                />
                <OrdinalChart
                  title="Adesão (treinos feitos)"
                  levels={ADH_LEVELS.map((v) => labelOf(ADHERENCE, v))}
                  points={pts.map(({ f, label }) => ({ label, index: nul(idx(ADH_LEVELS, f.adherence)) }))}
                />
                <OrdinalChart
                  title="Intensidade percebida"
                  levels={INT_LEVELS.map((v) => labelOf(INTENSITY, v))}
                  points={pts.map(({ f, label }) => ({ label, index: nul(idx(INT_LEVELS, f.intensity)) }))}
                />
              </CardContent>
              <CardContent className="border-t border-zinc-100">
                <p className="mb-2 text-sm font-medium">Relatos de dor ou desconforto</p>
                <div className="flex flex-wrap gap-2">
                  {pts.map(({ f, label }) => (
                    <span
                      key={f.id}
                      className={
                        f.has_pain
                          ? "inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-xs text-red-800 ring-1 ring-red-200"
                          : "inline-flex items-center gap-1 rounded-lg bg-zinc-50 px-2 py-1 text-xs text-zinc-500"
                      }
                    >
                      {f.has_pain && <AlertTriangle className="size-3" />}
                      {label}: {f.has_pain ? `sim${f.pain_level != null ? ` (${f.pain_level}/10)` : ""}` : "não"}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-xs text-zinc-500">
                  {answered.filter(({ f }) => f.has_pain).length} de {answered.length} ciclos com relato de dor.
                </p>
              </CardContent>
            </Card>

            {last && (
              <Card>
                <CardHeader>
                  <CardTitle>{prev ? "Comparação dos dois últimos ciclos" : "Último ciclo"}</CardTitle>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
                      <tr>
                        <th className="px-4 py-2 font-medium"> </th>
                        {prev && <th className="px-4 py-2 font-medium">{cycleName(prev.f, planName)}</th>}
                        <th className="px-4 py-2 font-medium">{cycleName(last.f, planName)}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {COMPARE.map((row) => (
                        <tr key={row.label}>
                          <td className="px-4 py-2 text-zinc-500">{row.label}</td>
                          {prev && <td className="px-4 py-2">{row.get(prev.a)}</td>}
                          <td className="px-4 py-2">{row.get(last.a)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Ruler className="size-4" /> Avaliação física
            </CardTitle>
            <Badge tone="info">Medida objetiva</Badge>
          </CardHeader>
          <CardContent className="text-sm">
            {assessments?.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[...assessments].reverse().map((m) => (
                  <div key={m.id} className="rounded-lg bg-zinc-50 p-3">
                    <p className="text-xs text-zinc-500">{formatDate(m.measured_on)}</p>
                    <p>
                      Peso: <strong>{m.weight_kg != null ? formatKg(m.weight_kg) : "—"}</strong> · Gordura:{" "}
                      <strong>{m.body_fat_pct != null ? `${String(m.body_fat_pct).replace(".", ",")}%` : "—"}</strong> · Cintura:{" "}
                      <strong>{m.waist_cm != null ? `${String(m.waist_cm).replace(".", ",")} cm` : "—"}</strong>
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-zinc-500">Nenhuma avaliação física registrada.</p>
            )}
            <Link href={`/treinador/alunos/${id}/avaliacao`} className="mt-3 inline-flex items-center gap-1 text-brand-700 hover:underline">
              Ver avaliação completa <ChevronRight className="size-4" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Histórico de ciclos</CardTitle>
          </CardHeader>
          {all.length ? (
            <ul className="divide-y divide-zinc-100">
              {[...all].reverse().map(({ f, a }) => {
                const cs = COLOR_STATUS[colorStatus(f)];
                return (
                  <li key={f.id}>
                    <Link href={`/treinador/feedbacks/${f.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-zinc-50 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{cycleName(f, planName)}</p>
                        <p className="text-zinc-500">
                          {f.plan_end_date ? `Término ${formatDate(f.plan_end_date)}` : "Sem data de término"}
                          {a.goals.length > 0 && ` · Objetivos: ${labelsOf(GOALS, a.goals).join(", ")}`}
                        </p>
                      </div>
                      {f.satisfaction != null && <Stars n={f.satisfaction} />}
                      <Badge tone={cs.tone}>{cs.label}</Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <CardContent className="text-sm text-zinc-500">Nenhum ciclo com feedback ainda.</CardContent>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Renovações</CardTitle>
          </CardHeader>
          {renewals.length ? (
            <ul className="divide-y divide-zinc-100 text-sm">
              {renewals.map(({ f }) => (
                <li key={f.id} className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-5">
                  <span>{cycleName(f, planName)}</span>
                  <ArrowRight className="size-4 text-zinc-400" />
                  <Link href={`/treinador/fichas/${f.next_plan_id}`} className="font-medium text-brand-700 hover:underline">
                    {planName.get(f.next_plan_id!) ?? "Nova ficha"}
                  </Link>
                  {f.used_at && <span className="text-zinc-500">· {formatDate(f.used_at.slice(0, 10))}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <CardContent className="text-sm text-zinc-500">
              Nenhuma renovação concluída. Ao montar a próxima ficha, use “Concluir renovação” para vincular o feedback.
            </CardContent>
          )}
        </Card>
      </div>
    </>
  );
}

function nul(i: number) {
  return i < 0 ? null : i;
}

function cycleName(f: { plan_id: string | null; plan_name: string }, names: Map<string, string>) {
  return (f.plan_id && names.get(f.plan_id)) || f.plan_name || "Ficha removida";
}

const COMPARE: { label: string; get: (a: StoredAnswers) => React.ReactNode }[] = [
  { label: "Satisfação", get: (a) => (a.satisfaction ? <Stars n={a.satisfaction} /> : "—") },
  { label: "Adesão", get: (a) => labelOf(ADHERENCE, a.adherence) },
  { label: "Intensidade", get: (a) => labelOf(INTENSITY, a.intensity) },
  { label: "Evolução", get: (a) => labelOf(PROGRESS, a.progress) },
  {
    label: "Dor",
    get: (a) => (a.has_pain === undefined ? "—" : a.has_pain ? `Sim${a.pain_level != null ? ` (${a.pain_level}/10)` : ""}` : "Não"),
  },
  { label: "Objetivos", get: (a) => labelsOf(GOALS, a.goals).join(", ") || "—" },
  { label: "Dias/semana", get: (a) => a.days_per_week ?? "—" },
  {
    label: "Tempo por treino",
    get: (a) => (a.session_time === "other" ? (a.session_time_other ?? "Outro") : labelOf(SESSION_TIME, a.session_time)),
  },
];
