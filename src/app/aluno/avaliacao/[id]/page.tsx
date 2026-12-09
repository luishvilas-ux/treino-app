import { Suspense } from "react";
import type { Metadata } from "next";
import { requireStudent } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { AssessmentFormContent } from "@/components/assessment/pages";

export const metadata: Metadata = { title: "Editar avaliação" };

export default function EditStudentAssessmentPage({ params }: PageProps<"/aluno/avaliacao/[id]">) {
  return (
    <>
      <PageHeader backHref="/aluno/avaliacao" backLabel="Corpo" title="Editar avaliação" />
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, supabase } = await requireStudent();
  return <AssessmentFormContent supabase={supabase} studentId={profile.id} assessmentId={id} isTrainer={false} />;
}
