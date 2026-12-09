import { Suspense } from "react";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { AssessmentFormContent } from "@/components/assessment/pages";

export const metadata: Metadata = { title: "Nova avaliação" };

export default function NewTrainerAssessmentPage({ params }: PageProps<"/treinador/alunos/[id]/avaliacao/nova">) {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireTrainer();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader backHref={`/treinador/alunos/${id}/avaliacao`} backLabel="Avaliações" title="Nova avaliação" />
      <AssessmentFormContent supabase={supabase} studentId={id} isTrainer />
    </div>
  );
}
