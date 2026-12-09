import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Activity, ClipboardList, Dumbbell, Plus, Users } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { daysAgoIso, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Início" };

export default function TrainerHomePage() {
  return (
    <>
      <PageHeader
        title="Início"
        description="Resumo dos seus alunos e treinos."
        actions={
          <>
            <Link href="/treinador/alunos/novo" className={buttonVariants({ variant: "outline" })}>
              <Plus /> Aluno
            </Link>
            <Link href="/treinador/fichas/nova" className={buttonVariants()}>
              <Plus /> Ficha
            </Link>
          </>
        }
      />
      <Suspense
        fallback={
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        }
      >
        <Stats />
      </Suspense>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Treinos concluídos recentemente</CardTitle>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <Suspense fallback={<div className="p-4"><ListSkeleton rows={3} /></div>}>
            <RecentWorkouts />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function Stats() {
  const { supabase } = await requireTrainer();
  const weekAgo = daysAgoIso(7);

  const [students, plans, exercises, workouts] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student").eq("is_active", true),
    supabase.from("workout_plans").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("exercises").select("id", { count: "exact", head: true }).eq("is_archived", false),
    supabase.from("workout_logs").select("id", { count: "exact", head: true }).gte("finished_at", weekAgo),
  ]);

  const items = [
    { label: "Alunos ativos", value: students.count ?? 0, icon: Users, href: "/treinador/alunos" },
    { label: "Fichas ativas", value: plans.count ?? 0, icon: ClipboardList, href: "/treinador/fichas" },
    { label: "Exercícios", value: exercises.count ?? 0, icon: Dumbbell, href: "/treinador/exercicios" },
    { label: "Treinos (7 dias)", value: workouts.count ?? 0, icon: Activity },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(({ label, value, icon: Icon, href }) => {
        const content = (
          <Card className="h-full p-4 transition-colors hover:border-zinc-300">
            <Icon className="size-5 text-brand-600" />
            <p className="mt-3 text-2xl font-bold tabular-nums">{value}</p>
            <p className="text-sm text-zinc-500">{label}</p>
          </Card>
        );
        return href ? (
          <Link key={label} href={href}>
            {content}
          </Link>
        ) : (
          <div key={label}>{content}</div>
        );
      })}
    </div>
  );
}

async function RecentWorkouts() {
  const { supabase } = await requireTrainer();
  const { data: logs } = await supabase
    .from("workout_logs")
    .select("id, session_name, finished_at, perceived_effort, student:profiles!workout_logs_student_id_fkey(id, full_name)")
    .not("finished_at", "is", null)
    .order("finished_at", { ascending: false })
    .limit(8);

  if (!logs?.length) {
    return <p className="p-5 text-sm text-zinc-500">Nenhum treino concluído ainda. Eles aparecem aqui quando os alunos finalizarem.</p>;
  }

  return (
    <ul className="divide-y divide-zinc-100">
      {logs.map((log) => (
        <li key={log.id}>
          <Link
            href={`/treinador/alunos/${log.student?.id}`}
            className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50 sm:px-5"
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{log.student?.full_name}</p>
              <p className="text-sm text-zinc-500">
                {log.session_name} · {formatDateTime(log.finished_at)}
              </p>
            </div>
            {log.perceived_effort && (
              <Badge tone={log.perceived_effort >= 9 ? "danger" : log.perceived_effort >= 7 ? "warning" : "success"}>
                Esforço {log.perceived_effort}/10
              </Badge>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
