import { Suspense } from "react";
import { TrainingCalendar } from "@/components/workout/training-calendar";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AlertTriangle, ClipboardList, FileBarChart, Mail, MessageSquareHeart, Pencil, Phone, Plus, Sparkles, Ruler, TrendingUp, Cake, Target } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { InviteButton, NewStudentInvite } from "@/components/trainer/invite";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { daysAgoIso, formatDate, formatDateTime, plural } from "@/lib/utils";

export const metadata: Metadata = { title: "Aluno" };

export default function StudentPage({ params, searchParams }: PageProps<"/treinador/alunos/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <StudentDetail params={params} searchParams={searchParams as Promise<{ criado?: string }>} />
    </Suspense>
  );
}

function age(birth: string | null) {
  if (!birth) return null;
  const b = new Date(`${birth}T12:00:00`);
  const now = new Date();
  let a = now.getFullYear() - b.getFullYear();
  if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) a--;
  return a;
}

async function StudentDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ criado?: string }>;
}) {
  const [{ id }, { criado }] = await Promise.all([params, searchParams]);
  const { supabase, profile: trainer } = await requireTrainer();

  const { data: student } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .eq("role", "student")
    .maybeSingle();
  if (!student) notFound();

  const [{ data: plans }, { data: logs }, { data: days }] = await Promise.all([
    supabase
      .from("workout_plans")
      .select("id, name, is_active, start_date, end_date, updated_at, sessions:workout_sessions(id)")
      .eq("student_id", id)
      .order("is_active", { ascending: false })
      .order("updated_at", { ascending: false }),
    supabase
      .from("workout_logs")
      .select("id, session_name, started_at, finished_at, perceived_effort, comment")
      .eq("student_id", id)
      .order("started_at", { ascending: false })
      .limit(10),
    supabase
      .from("workout_logs")
      .select("finished_at")
      .eq("student_id", id)
      .not("finished_at", "is", null)
      .gte("finished_at", daysAgoIso(400))
      .limit(2000),
  ]);

  const years = age(student.birth_date);

  return (
    <>
      <PageHeader
        backHref="/treinador/alunos"
        backLabel="Alunos"
        title={
          <span className="flex flex-wrap items-center gap-3">
            <Avatar name={student.full_name || student.email} id={student.id} />
            {student.full_name || student.email}
            {!student.is_active && <Badge>Inativo</Badge>}
          </span>
        }
        actions={
          <>
            <InviteButton studentName={student.full_name || ""} email={student.email} phone={student.phone} trainerName={trainer.full_name} />
            <Link href={`/treinador/alunos/${id}/editar`} className={buttonVariants({ variant: "outline" })}>
              <Pencil /> Editar
            </Link>
            <Link href={`/treinador/fichas/ia?aluno=${id}`} className={buttonVariants({ variant: "outline" })}>
              <Sparkles /> Gerar com IA
            </Link>
            <Link href={`/treinador/fichas/nova?aluno=${id}`} className={buttonVariants()}>
              <Plus /> Nova ficha
            </Link>
          </>
        }
      />

      {criado && (
        <NewStudentInvite
          studentName={student.full_name || ""}
          email={student.email}
          phone={student.phone}
          trainerName={trainer.full_name}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-1">
          <Card>
            <CardContent className="flex flex-col gap-3 text-sm">
              <InfoRow icon={Mail}>{student.email}</InfoRow>
              {student.phone && <InfoRow icon={Phone}>{student.phone}</InfoRow>}
              {student.birth_date && (
                <InfoRow icon={Cake}>
                  {formatDate(student.birth_date)}
                  {years !== null && <span className="text-zinc-500"> · {years} anos</span>}
                </InfoRow>
              )}
              <InfoRow icon={Target}>{student.goal || <span className="text-zinc-400">Objetivo não informado</span>}</InfoRow>
            </CardContent>
          </Card>

          {student.notes && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="mb-1 flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="size-4" /> Observações e restrições
              </p>
              <p className="whitespace-pre-line">{student.notes}</p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Fichas de treino</CardTitle>
            </CardHeader>
            {plans && plans.length > 0 ? (
              <ul className="divide-y divide-zinc-100">
                {plans.map((p) => (
                  <li key={p.id}>
                    <Link href={`/treinador/fichas/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50 sm:px-5">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{p.name}</p>
                        <p className="text-sm text-zinc-500">
                          {plural(p.sessions.length, "sessão", "sessões")}
                          {p.start_date && ` · desde ${formatDate(p.start_date)}`}
                          {p.end_date && ` até ${formatDate(p.end_date)}`}
                        </p>
                      </div>
                      <Badge tone={p.is_active ? "success" : "neutral"}>{p.is_active ? "Ativa" : "Inativa"}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <CardContent className="flex flex-col items-start gap-3 text-sm text-zinc-500">
                <span className="flex items-center gap-2">
                  <ClipboardList className="size-4" /> Nenhuma ficha criada para este aluno.
                </span>
                <Link href={`/treinador/fichas/nova?aluno=${id}`} className={buttonVariants({ size: "sm" })}>
                  <Plus /> Criar ficha
                </Link>
              </CardContent>
            )}
          </Card>

          <TrainingCalendar finishedAt={(days ?? []).map((d) => d.finished_at!).filter(Boolean)} />

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>Últimos treinos</CardTitle>
              <div className="flex flex-wrap gap-2">
                <Link href={`/treinador/alunos/${id}/avaliacao`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <Ruler /> Avaliação física
                </Link>
                <Link href={`/treinador/alunos/${id}/cargas`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <TrendingUp /> Evolução de cargas
                </Link>
                <Link href={`/treinador/alunos/${id}/questionario`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <ClipboardList /> Questionários
                </Link>
                <Link href={`/treinador/alunos/${id}/feedback`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <MessageSquareHeart /> Feedback e evolução
                </Link>
                <Link href={`/treinador/alunos/${id}/relatorio`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <FileBarChart /> Relatório mensal
                </Link>
              </div>
            </CardHeader>
            {logs && logs.length > 0 ? (
              <ul className="divide-y divide-zinc-100">
                {logs.map((l) => (
                  <li key={l.id}>
                    <Link
                      href={`/treinador/treinos/${l.id}`}
                      className="flex items-start justify-between gap-3 px-4 py-3 text-sm hover:bg-zinc-50 sm:px-5"
                    >
                    <div className="min-w-0">
                      <p className="font-medium">{l.session_name || "Treino"}</p>
                      <p className="text-zinc-500">{formatDateTime(l.started_at)}</p>
                      {l.comment && <p className="mt-1 text-zinc-600 italic">“{l.comment}”</p>}
                    </div>
                    {l.finished_at ? (
                      l.perceived_effort ? (
                        <Badge tone={l.perceived_effort >= 9 ? "danger" : l.perceived_effort >= 7 ? "warning" : "success"}>
                          Esforço {l.perceived_effort}/10
                        </Badge>
                      ) : (
                        <Badge tone="success">Concluído</Badge>
                      )
                    ) : (
                      <Badge tone="info">Em andamento</Badge>
                    )}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <CardContent className="text-sm text-zinc-500">Nenhum treino registrado ainda.</CardContent>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function InfoRow({ icon: Icon, children }: { icon: typeof Mail; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-zinc-400" />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}
