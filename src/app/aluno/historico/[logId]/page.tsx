import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, PartyPopper } from "lucide-react";
import { requireStudent } from "@/lib/dal";
import { getLogDetail, LogDetail } from "@/components/workout/log-detail";
import { ReactionCard } from "@/components/workout/reaction";
import { getReaction } from "@/lib/reactions";
import { getFinishQuote } from "@/lib/quotes";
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
  const { profile, supabase } = await requireStudent();
  const justFinished = query.concluido === "1";
  const [data, reaction, quote] = await Promise.all([
    getLogDetail(supabase, logId),
    getReaction(supabase, logId),
    justFinished ? getFinishQuote(supabase, profile.trainer_id, logId) : Promise.resolve(null),
  ]);

  return (
    <>
      {justFinished && (
        <div className="flex flex-col gap-3 rounded-2xl bg-brand-600 p-4 text-white">
          <div className="flex items-center gap-3">
            <PartyPopper className="size-8 shrink-0" />
            <div>
              <p className="font-semibold">Treino concluído! Mandou bem 💪</p>
              <p className="text-sm text-brand-50">Seu treinador já pode ver o que você registrou.</p>
            </div>
          </div>
          {quote && (
            <figure className="rounded-xl bg-white/10 p-3">
              <blockquote className="text-lg leading-snug font-medium">“{quote.text}”</blockquote>
              <figcaption className="mt-1 text-sm text-brand-50">— {quote.signature}</figcaption>
            </figure>
          )}
        </div>
      )}
      {reaction && reaction !== "unavailable" && <ReactionCard emoji={reaction.emoji} message={reaction.message} />}
      <LogDetail data={data} />
    </>
  );
}
