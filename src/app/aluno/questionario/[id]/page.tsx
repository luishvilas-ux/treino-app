import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";
import { requireStudent } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { KIND_INTRO } from "@/lib/questionnaire/core";
import { QuestionnaireForm } from "./questionnaire-form";

export const metadata: Metadata = { title: "Questionário" };

export default function StudentQuestionnairePage({ params }: PageProps<"/aluno/questionario/[id]">) {
  return (
    <div>
      <PageHeader backHref="/aluno" backLabel="Treinos" title="Questionário" />
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, supabase } = await requireStudent();
  if (!profile.is_active) notFound();

  const { data: row } = await supabase
    .from("student_questionnaires")
    .select("id, kind, status")
    .eq("id", id)
    .eq("student_id", profile.id)
    .maybeSingle();
  if (!row) notFound();

  if (row.status !== "pendente") {
    return (
      <Card className="flex flex-col items-center p-8 text-center">
        <CheckCircle2 className="mb-3 size-8 text-brand-600" />
        <p className="font-medium">Questionário enviado</p>
        <p className="mt-1 max-w-xs text-sm text-zinc-500">Obrigado! Seu treinador vai usar suas respostas para montar o seu treino.</p>
        <Link href="/aluno" className={buttonVariants({ className: "mt-4" })}>
          Voltar aos treinos
        </Link>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600">{KIND_INTRO[row.kind]}</p>
      <QuestionnaireForm id={row.id} kind={row.kind} />
    </div>
  );
}
