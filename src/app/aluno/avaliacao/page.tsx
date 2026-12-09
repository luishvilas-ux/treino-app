import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { requireStudent } from "@/lib/dal";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { AssessmentListContent } from "@/components/assessment/pages";

export const metadata: Metadata = { title: "Corpo" };

export default function StudentAssessmentsPage({ searchParams }: PageProps<"/aluno/avaliacao">) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Corpo</h1>
          <p className="text-sm text-zinc-500">Peso, medidas, avaliação física e fotos.</p>
        </div>
        <Link href="/aluno/avaliacao/nova" className={buttonVariants({ size: "sm" })}>
          <Plus /> Registrar
        </Link>
      </div>
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Content searchParams={searchParams as Promise<{ salvo?: string; info?: string }>} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<{ salvo?: string; info?: string }> }) {
  const { salvo, info } = await searchParams;
  const { profile, supabase } = await requireStudent();
  return <AssessmentListContent supabase={supabase} studentId={profile.id} basePath="/aluno/avaliacao" saved={!!salvo} info={info} />;
}
