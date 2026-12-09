import { Suspense } from "react";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { AssessmentFormContent } from "@/components/assessment/pages";

export const metadata: Metadata = { title: "Editar avaliação" };

export default function EditTrainerAssessmentPage({ params }: PageProps<"/treinador/alunos/[id]/avaliacao/[aid]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string; aid: string }> }) {
  const { id, aid } = await params;
  const { supabase } = await requireTrainer();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader backHref={`/treinador/alunos/${id}/avaliacao`} backLabel="Avaliações" title="Editar avaliação" />
      <AssessmentFormContent supabase={supabase} studentId={id} assessmentId={aid} isTrainer />
    </div>
  );
}
