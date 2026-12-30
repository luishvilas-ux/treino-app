import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { CalendarClock, Check, ChevronRight, CirclePlay, ClipboardList, Flame, Lock, Medal, Share2, Trophy } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { cn, daysAgoIso, deadlineLabel, formatDate, formatDateTime, hoursAgoIso, planDeadline, plural, relativeDay, toBRDate, todayBR } from "@/lib/utils";
import { StudentFeedbackCard } from "@/components/feedback/student-feedback-card";
import { feedbackAvailability } from "@/lib/feedback/core";
import { getFeedbackSettings } from "@/lib/feedback/data";
import { weekDays, weekStreaks } from "@/lib/progress/core";
import { StudentOnboarding } from "@/components/onboarding/student-onboarding";
import { FeedTeaser } from "@/components/feed/feed-teaser";
import { OfflineWarmup } from "@/components/pwa/offline-pages";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { GoalsCard } from "@/components/goals/goals-card";

export const metadata: Metadata = { title: "Meus treinos" };

export default function StudentHomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-36 w-full rounded-xl" />
          <ListSkeleton rows={3} />
        </div>
      }
    >
      <StudentHome />
    </Suspense>
  );
}

async function StudentHome() {
  const { profile, supabase, isTrainer, trainerId } = await requireAthlete();
  const firstName = profile.full_name.split(" ")[0] || "aluno";

  if (!profile.is_active) {
    return (
      <div className="flex flex-col items-center py-12 text-center">
        <div className="mb-4 rounded-full bg-zinc-100 p-4 text-zinc-500">
          <Lock className="size-7" />
        </div>
        <h1 className="text-xl font-bold">Olá, {firstName}</h1>
        <p className="mt-2 max-w-xs text-zinc-500">Seu acesso aos treinos está desativado no momento. Fale com seu treinador.</p>
      </div>
    );
  }

  const [{ data: plans }, { data: logs }, { data: recentDays }] = await Promise.all([
    supabase
      .from("workout_plans")
      .select("id, name, description, end_date, sessions:workout_sessions(id, name, description, position, exercises:session_exercises(id))")
      // Filtros explícitos: o treinador em "Meus treinos" também enxerga as fichas dos alunos.
      .eq("student_id", profile.id)
      .eq("is_active", true)
      .order("created_at", { ascending: false }),
    supabase
      .from("workout_logs")
      .select("id, session_id, session_name, started_at, finished_at, perceived_effort")
      .eq("student_id", profile.id)
      .order("started_at", { ascending: false })
      .limit(40),
    supabase
      .from("workout_logs")
      .select("finished_at")
      .eq("student_id", profile.id)
      .not("finished_at", "is", null)
      .gte("finished_at", daysAgoIso(400))
      .limit(2000),
  ]);

  // Contagem de treinos concluídos em cada ficha (desde o início dela).
  const planIds = (plans ?? []).map((p) => p.id);
  const { data: planLogs } = planIds.length
    ? await supabase
        .from("workout_logs")
        .select("plan_id")
        .in("plan_id", planIds)
        .eq("student_id", profile.id)
        .not("finished_at", "is", null)
    : { data: [] as { plan_id: string | null }[] };
  // Feedback do ciclo (módulo opcional: se a migração 004 não foi aplicada, nada aparece).
  const [fbSettings, { data: feedbacks }] = await Promise.all([
    isTrainer ? Promise.resolve(null) : getFeedbackSettings(supabase, trainerId),
    planIds.length && !isTrainer
      ? supabase.from("plan_feedbacks").select("plan_id, status").in("plan_id", planIds)
      : Promise.resolve({ data: [] as { plan_id: string | null; status: string }[] }),
  ]);
  const feedbackByPlan = new Map((feedbacks ?? []).map((f) => [f.plan_id, f.status]));
  const today = todayBR();
  const streak = weekStreaks(
    (recentDays ?? []).map((d) => toBRDate(d.finished_at!)),
    today,
  );

  const trainedDates = (recentDays ?? []).map((d) => toBRDate(d.finished_at!));
  const week = weekDays(trainedDates, today);
  const trainedDays = week.filter((d) => d.done).length;

  const doneByPlan = new Map<string, number>();
  for (const l of planLogs ?? []) if (l.plan_id) doneByPlan.set(l.plan_id, (doneByPlan.get(l.plan_id) ?? 0) + 1);

  // Questionário pendente (se a tabela ainda não existe no banco, simplesmente não aparece).
  const { data: pendingQuestionnaires } = isTrainer
    ? { data: null }
    : await supabase
        .from("student_questionnaires")
        .select("id, kind")
        .eq("student_id", profile.id)
        .eq("status", "pendente")
        .order("requested_at", { ascending: false })
        .limit(1);
  const pendingQuestionnaire = pendingQuestionnaires?.[0];

  const allLogs = logs ?? [];
  const cutoff = hoursAgoIso(12);
  const openLog = allLogs.find((l) => !l.finished_at && l.started_at >= cutoff);
  const finished = allLogs.filter((l) => l.finished_at);

  // Última vez que cada sessão foi concluída.
  const lastDone = new Map<string, string>();
  for (const l of finished) if (l.session_id && !lastDone.has(l.session_id)) lastDone.set(l.session_id, l.finished_at!);

  // Sugestão: a sessão seguinte à última concluída de cada ficha.
  const nextOf = (plan: NonNullable<typeof plans>[number]) => {
    const sessions = [...plan.sessions].sort((a, b) => a.position - b.position);
    const lastInPlan = finished.find((l) => sessions.some((s) => s.id === l.session_id));
    if (!lastInPlan) return sessions[0];
    const idx = sessions.findIndex((s) => s.id === lastInPlan.session_id);
    return sessions[(idx + 1) % sessions.length];
  };
  const nextSession = plans?.[0] ? nextOf(plans[0]) : undefined;

  // Para abrir sem internet: Início, histórico, fichas, treinos e os últimos registros.
  const offlineUrls = [
    "/aluno",
    "/aluno/historico",
    ...(plans ?? []).flatMap((p) => [`/aluno/ficha/${p.id}`, ...p.sessions.map((x) => `/aluno/treino/${x.id}`)]),
    ...finished.slice(0, 3).map((l) => `/aluno/historico/${l.id}`),
  ];

  return (
    <div className="flex flex-col gap-6">
      <OfflineWarmup urls={offlineUrls} />
      <InstallPrompt className="-mb-2" />
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Olá, {firstName}! 💪</h1>
        <p className="text-zinc-500">{openLog ? "Seu treino está em andamento." : "Bora treinar hoje?"}</p>
      </div>

      {pendingQuestionnaire && (
        <Link
          href={`/aluno/questionario/${pendingQuestionnaire.id}`}
          className="flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm"
        >
          <ClipboardList className="size-5 shrink-0 text-brand-700" />
          <span className="flex-1">
            <span className="block font-semibold text-zinc-900">
              {pendingQuestionnaire.kind === "anamnese" ? "Responda seu questionário inicial" : "Responda o questionário da sua nova ficha"}
            </span>
            <span className="text-zinc-600">Seu treinador precisa dele para montar seu treino. Leva poucos minutos.</span>
          </span>
          <ChevronRight className="size-4 text-zinc-400" />
        </Link>
      )}

      {!isTrainer && <StudentOnboarding hasWorkout={(recentDays ?? []).length > 0 || finished.length > 0} />}

      {(plans?.length ?? 0) > 0 && (
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Sua semana</h2>
            <span className="text-sm text-zinc-500">{plural(trainedDays, "dia de treino", "dias de treino")}</span>
          </div>
          <ol className="mt-3 grid grid-cols-7 gap-1 text-center" aria-label="Treinos desta semana">
            {week.map((d) => (
              <li key={d.date} className="flex flex-col items-center gap-1">
                <span className={cn("text-xs", d.isToday ? "font-semibold text-zinc-900" : "text-zinc-500")}>{d.letter}</span>
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full text-sm",
                    d.done
                      ? "bg-brand-600 text-white"
                      : d.isFuture
                        ? "border border-dashed border-zinc-200 text-zinc-300"
                        : "bg-zinc-100 text-zinc-400",
                    d.isToday && !d.done && "ring-2 ring-brand-600 ring-offset-2 ring-offset-surface",
                  )}
                  aria-label={`${formatDate(d.date)}${d.done ? ": treinou" : ""}`}
                >
                  {d.done ? <Check className="size-4.5" strokeWidth={3} /> : Number(d.date.slice(8))}
                </span>
              </li>
            ))}
          </ol>
          <Link
            href="/aluno/conquistas"
            className="mt-3 flex items-center gap-2 border-t border-zinc-100 pt-3 text-sm"
          >
            {streak.current > 0 ? <Flame className="size-4.5 shrink-0 text-orange-500" /> : <Medal className="size-4.5 shrink-0 text-amber-500" />}
            <span className="min-w-0 flex-1 text-zinc-600">
              {streak.current > 0 ? (
                <>
                  <strong className="text-zinc-900">{plural(streak.current, "semana seguida", "semanas seguidas")}</strong>
                  {!streak.trainedThisWeek && " · treine esta semana para manter"}
                </>
              ) : (
                "Treine esta semana para começar uma sequência"
              )}
            </span>
            <span className="shrink-0 text-brand-700">Conquistas</span>
            <ChevronRight className="size-4 shrink-0 text-zinc-300" />
          </Link>
          {!openLog && nextSession && (
            <Link href={`/aluno/treino/${nextSession.id}`} className={buttonVariants({ size: "lg", className: "mt-3 w-full" })}>
              <CirclePlay /> Começar {nextSession.name}
            </Link>
          )}
        </Card>
      )}

      <Suspense fallback={<Skeleton className="h-20 w-full rounded-xl" />}>
        <GoalsCard />
      </Suspense>

      {openLog && (
        <Card className="border-brand-600 bg-brand-50 p-4">
          <p className="text-sm font-medium text-brand-800">Treino em andamento</p>
          <p className="text-lg font-semibold">{openLog.session_name}</p>
          <p className="text-sm text-zinc-600">Iniciado {formatDateTime(openLog.started_at)}</p>
          <Link href={`/aluno/registro/${openLog.id}`} className={buttonVariants({ size: "lg", className: "mt-3 w-full" })}>
            <CirclePlay /> Continuar treino
          </Link>
        </Card>
      )}

      {!plans?.length ? (
        <Card className="flex flex-col items-center p-8 text-center">
          <ClipboardList className="mb-3 size-8 text-zinc-300" />
          <p className="font-medium">Nenhuma ficha disponível</p>
          {isTrainer ? (
            <>
              <p className="mt-1 text-sm text-zinc-500">
                Monte uma ficha para você: em Fichas → Nova ficha, escolha <strong>&ldquo;Eu (meus treinos)&rdquo;</strong> e ative-a.
              </p>
              <Link href="/treinador/fichas/nova?aluno=eu" className={buttonVariants({ className: "mt-4" })}>
                Criar minha ficha
              </Link>
            </>
          ) : (
            <p className="mt-1 text-sm text-zinc-500">Assim que seu treinador liberar sua ficha, ela aparece aqui.</p>
          )}
        </Card>
      ) : (
        plans.map((plan) => {
          const sessions = [...plan.sessions].sort((a, b) => a.position - b.position);
          const nextId = nextOf(plan)?.id;

          const doneCount = doneByPlan.get(plan.id) ?? 0;
          const deadline = planDeadline(plan.end_date);
          const fbStatus = feedbackByPlan.get(plan.id) ?? null;
          const fbAvail = fbSettings
            ? feedbackAvailability({
                endDate: plan.end_date,
                today,
                leadDays: fbSettings.feedback_lead_days,
                enabled: fbSettings.feedback_enabled,
                status: fbStatus,
              })
            : null;
          const showFeedback =
            !!fbAvail && fbStatus !== "used" && fbStatus !== "closed" && (fbAvail.open || fbStatus !== null);

          return (
            <section key={plan.id} className="flex flex-col gap-3">
              {showFeedback && (
                <StudentFeedbackCard planId={plan.id} endDate={plan.end_date} daysLeft={fbAvail.daysLeft} status={fbStatus} />
              )}
              {!showFeedback && deadline && deadline.status !== "ok" && (
                <div
                  className={cn(
                    "flex gap-3 rounded-xl border p-3 text-sm",
                    deadline.status === "expired"
                      ? "border-red-200 bg-red-50 text-red-800"
                      : "border-amber-200 bg-amber-50 text-amber-900",
                  )}
                >
                  <CalendarClock className="mt-0.5 size-5 shrink-0" />
                  <p>
                    <strong>
                      {deadline.status === "expired" ? "Hora de trocar a ficha!" : "Sua ficha está acabando"}
                    </strong>{" "}
                    &ldquo;{plan.name}&rdquo; {deadlineLabel(deadline.days)} ({formatDate(plan.end_date)}).{" "}
                    {isTrainer ? "Hora de montar a próxima para você." : "Fale com seu treinador para montar a próxima."}
                  </p>
                </div>
              )}
              <div>
                <h2 className="font-semibold text-zinc-900">{plan.name}</h2>
                <p className="text-sm text-zinc-500">
                  <Trophy className="mr-1 inline size-3.5 text-amber-500" />
                  {plural(doneCount, "treino feito", "treinos feitos")}
                  {deadline && deadline.status === "ok" ? ` · ${deadlineLabel(deadline.days)}` : ""}
                </p>
                {plan.description && <p className="text-sm whitespace-pre-line text-zinc-500">{plan.description}</p>}
                <Link href={`/aluno/ficha/${plan.id}`} className="mt-1 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
                  <Share2 className="size-3.5" /> Ver ficha completa / PDF
                </Link>
              </div>
              {sessions.length === 0 ? (
                <p className="text-sm text-zinc-500">Esta ficha ainda não tem treinos.</p>
              ) : (
                sessions.map((s) => {
                  const isNext = s.id === nextId && !openLog;
                  const done = lastDone.get(s.id);
                  return (
                    <Link key={s.id} href={`/aluno/treino/${s.id}`}>
                      <Card
                        className={cn(
                          "flex items-center gap-3 p-4 transition-colors active:bg-zinc-50",
                          isNext && "border-brand-600 ring-2 ring-brand-600/15",
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-lg font-semibold">{s.name}</p>
                            {isNext && <Badge tone="success">Sugerido hoje</Badge>}
                          </div>
                          {s.description && <p className="truncate text-sm text-zinc-600">{s.description}</p>}
                          <p className="text-sm text-zinc-500">
                            {plural(s.exercises.length, "exercício", "exercícios")} ·{" "}
                            {done ? `feito ${relativeDay(done)}` : "ainda não feito"}
                          </p>
                        </div>
                        <ChevronRight className="size-6 shrink-0 text-zinc-300" />
                      </Card>
                    </Link>
                  );
                })
              )}
            </section>
          );
        })
      )}

      <Suspense fallback={<Skeleton className="h-20 w-full rounded-xl" />}>
        <FeedTeaser />
      </Suspense>

      {finished.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Últimos treinos</h2>
            <Link href="/aluno/historico" className="text-sm text-brand-700">
              Ver todos
            </Link>
          </div>
          <Card className="divide-y divide-zinc-100">
            {finished.slice(0, 3).map((l) => (
              <Link key={l.id} href={`/aluno/historico/${l.id}`} className="flex items-center gap-3 px-4 py-3">
                <Trophy className="size-5 shrink-0 text-amber-500" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{l.session_name}</p>
                  <p className="text-sm text-zinc-500">{relativeDay(l.finished_at)}</p>
                </div>
                {l.perceived_effort && <Badge>Esforço {l.perceived_effort}/10</Badge>}
              </Link>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}
