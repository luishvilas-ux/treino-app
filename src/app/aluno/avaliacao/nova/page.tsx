import { Suspense } from "react";
import type { Metadata } from "next";
import { requireStudent } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { AssessmentFormContent } from "@/components/assessment/pages";

export const metadata: Metadata = { title: "Nova avaliação" };

export default function NewStudentAssessmentPage() {
  return (
    <>
      <PageHeader backHref="/aluno/avaliacao" backLabel="Corpo" title="Nova avaliação" description="Preencha só o que tiver. Dá para editar depois." />
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { profile, supabase } = await requireStudent();
  return <AssessmentFormContent supabase={supabase} studentId={profile.id} isTrainer={false} />;
}
