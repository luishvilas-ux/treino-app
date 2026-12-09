import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { getLogDetail, LogDetail } from "@/components/workout/log-detail";
import { ListSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Treino registrado" };

export default function TrainerLogPage({ params }: PageProps<"/treinador/treinos/[logId]">) {
  return (
    <div className="mx-auto max-w-2xl">
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <TrainerLog params={params} />
      </Suspense>
    </div>
  );
}

async function TrainerLog({ params }: { params: Promise<{ logId: string }> }) {
  const { logId } = await params;
  const { supabase } = await requireTrainer();
  const data = await getLogDetail(supabase, logId);
  const { data: student } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .eq("id", data.log.student_id)
    .maybeSingle();

  return (
    <div className="space-y-4">
      {student && (
        <Link
          href={`/treinador/alunos/${student.id}`}
          className="inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900"
        >
          <ChevronLeft className="size-4" /> {student.full_name || student.email}
        </Link>
      )}
      <LogDetail data={data} />
    </div>
  );
}
