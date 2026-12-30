import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { KIND_LABEL, answersToText, type Answers } from "@/lib/questionnaire/core";
import { ImportPlanForm, type QuestionnaireInfo } from "./import-plan-form";

export const metadata: Metadata = { title: "Importar ficha do Claude" };

export default function ImportPlanPage({ searchParams }: PageProps<"/treinador/fichas/importar">) {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Importar ficha do Claude"
        description="Gere o treino no Claude com seus livros e estudos, cole aqui e valide no app antes de liberar ao aluno."
        backHref="/treinador/fichas"
        backLabel="Fichas"
      />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <ImportPlan searchParams={searchParams as Promise<{ aluno?: string }>} />
      </Suspense>
    </div>
  );
}

async function ImportPlan({ searchParams }: { searchParams: Promise<{ aluno?: string }> }) {
  const { aluno } = await searchParams;
  const { supabase, profile } = await requireTrainer();

  const [{ data: students }, { data: library }, { data: answered }, { data: settings }] = await Promise.all([
    // Alunos do treinador + o próprio treinador ("Eu (meus treinos)").
    supabase
      .from("profiles")
      .select("id, full_name, is_active, goal, notes")
      .or(`role.eq.student,id.eq.${profile.id}`)
      .order("is_active", { ascending: false })
      .order("full_name"),
    supabase.from("exercises").select("name").eq("is_archived", false).order("name"),
    // Questionários respondidos (inclui os já usados, para poder refazer a ficha). Sem a tabela, vem vazio.
    supabase
      .from("student_questionnaires")
      .select("id, student_id, kind, answers")
      .in("status", ["respondido", "usado"])
      .order("answered_at", { ascending: false }),
    supabase.from("trainer_settings").select("claude_url").eq("trainer_id", profile.id).maybeSingle(),
  ]);

  // O mais recente de cada aluno.
  const questionnaires: Record<string, QuestionnaireInfo> = {};
  for (const q of answered ?? []) {
    if (questionnaires[q.student_id]) continue;
    const a = q.answers as Answers;
    const days = Number(a.dias_semana);
    const minutes = Number(a.minutos);
    questionnaires[q.student_id] = {
      id: q.id,
      label: KIND_LABEL[q.kind],
      text: answersToText(q.kind, a),
      sessions: days >= 1 && days <= 6 ? days : null,
      minutes: [30, 45, 60, 75, 90].includes(minutes) ? minutes : null,
    };
  }

  const options = [
    ...(students ?? []).filter((s) => s.id === profile.id).map((s) => ({ ...s, full_name: "Eu (meus treinos)", isSelf: true })),
    ...(students ?? []).filter((s) => s.id !== profile.id).map((s) => ({ ...s, isSelf: false })),
  ];

  if (!options.some((s) => !s.isSelf) && !options.length) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-3 text-sm">
          <p>Cadastre um aluno antes de importar uma ficha.</p>
          <Link href="/treinador/alunos/novo" className={buttonVariants()}>
            Cadastrar aluno
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <ImportPlanForm
          students={options}
          library={(library ?? []).map((e) => e.name)}
          questionnaires={questionnaires}
          claudeUrl={settings?.claude_url ?? ""}
          defaultStudentId={options.some((s) => s.id === aluno) ? aluno : undefined}
        />
      </CardContent>
    </Card>
  );
}
