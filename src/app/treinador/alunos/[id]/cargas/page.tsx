import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { getLoadHistory, LoadHistory } from "@/components/workout/load-history";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Cargas do aluno" };

export default function TrainerStudentLoadsPage({ params }: PageProps<"/treinador/alunos/[id]/cargas">) {
  return (
    <div className="mx-auto max-w-2xl">
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Loads params={params} />
      </Suspense>
    </div>
  );
}

async function Loads({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireTrainer();
  const { data: student } = await supabase.from("profiles").select("id, full_name, email").eq("id", id).maybeSingle();
  if (!student) notFound();
  const data = await getLoadHistory(supabase, id);
  return (
    <>
      <PageHeader
        backHref={`/treinador/alunos/${id}`}
        backLabel={student.full_name || student.email}
        title="Evolução de cargas"
        description="Maior carga usada em cada treino concluído, por exercício."
      />
      <LoadHistory data={data} emptyText="Este aluno ainda não registrou cargas em treinos concluídos." />
    </>
  );
}
