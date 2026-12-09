import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { AssessmentListContent } from "@/components/assessment/pages";

export const metadata: Metadata = { title: "Avaliação física" };

export default function TrainerAssessmentsPage({ params, searchParams }: PageProps<"/treinador/alunos/[id]/avaliacao">) {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <Content params={params} searchParams={searchParams as Promise<{ salvo?: string; info?: string }>} />
    </Suspense>
  );
}

async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ salvo?: string; info?: string }>;
}) {
  const [{ id }, { salvo, info }] = await Promise.all([params, searchParams]);
  const { supabase } = await requireTrainer();
  const { data: student } = await supabase.from("profiles").select("full_name").eq("id", id).eq("role", "student").maybeSingle();
  if (!student) notFound();
  const base = `/treinador/alunos/${id}/avaliacao`;
  return (
    <>
      <PageHeader
        backHref={`/treinador/alunos/${id}`}
        backLabel={student.full_name}
        title="Avaliação física e medidas"
        description={`${student.full_name} também pode registrar pelo próprio app.`}
        actions={
          <Link href={`${base}/nova`} className={buttonVariants()}>
            <Plus /> Nova avaliação
          </Link>
        }
      />
      <AssessmentListContent supabase={supabase} studentId={id} basePath={base} saved={!!salvo} info={info} />
    </>
  );
}
