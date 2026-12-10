import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, PartyPopper } from "lucide-react";
import { requireStudent } from "@/lib/dal";
import { getLogDetail, LogDetail } from "@/components/workout/log-detail";
import { ReactionCard } from "@/components/workout/reaction";
import { getReaction } from "@/lib/reactions";
import { ListSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Treino realizado" };

export default function StudentLogPage({ params, searchParams }: PageProps<"/aluno/historico/[logId]">) {
  return (
    <div className="space-y-4">
      <Link href="/aluno/historico" className="inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900">
        <ChevronLeft className="size-4" /> Histórico
      </Link>
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <StudentLog params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StudentLog({
  params,
  searchParams,
}: {
  params: Promise<{ logId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ logId }, query] = await Promise.all([params, searchParams]);
  const { supabase } = await requireStudent();
  const [data, reaction] = await Promise.all([getLogDetail(supabase, logId), getReaction(supabase, logId)]);

  return (
    <>
      {query.concluido === "1" && (
        <div className="flex items-center gap-3 rounded-2xl bg-brand-600 p-4 text-white">
          <PartyPopper className="size-8 shrink-0" />
          <div>
            <p className="font-semibold">Treino concluído! Mandou bem 💪</p>
            <p className="text-sm text-brand-50">Seu treinador já pode ver o que você registrou.</p>
          </div>
        </div>
      )}
      {reaction && reaction !== "unavailable" && <ReactionCard emoji={reaction.emoji} message={reaction.message} />}
      <LogDetail data={data} />
    </>
  );
}
