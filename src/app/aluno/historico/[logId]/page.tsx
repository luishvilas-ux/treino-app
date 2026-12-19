import { notFound } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, PartyPopper, Share2 } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { getLogDetail, LogDetail } from "@/components/workout/log-detail";
import { ReactionCard } from "@/components/workout/reaction";
import { getReaction } from "@/lib/reactions";
import { getFinishQuote } from "@/lib/quotes";
import { ListSkeleton } from "@/components/ui/skeleton";
import { ShareWorkoutButton } from "@/components/feed/share-workout";
import { shareText } from "@/lib/workout/share";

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
  const { profile, supabase, isTrainer, trainerId } = await requireAthlete();
  const justFinished = query.concluido === "1";
  const [data, reaction, quote] = await Promise.all([
    getLogDetail(supabase, logId),
    getReaction(supabase, logId),
    justFinished ? getFinishQuote(supabase, trainerId, logId, { self: isTrainer }) : Promise.resolve(null),
  ]);
  // Em "Meus treinos", o treinador vê aqui só os próprios treinos (os dos alunos ficam no painel).
  if (data.log.student_id !== profile.id) notFound();

  return (
    <>
      {justFinished && (
        <div className="flex flex-col gap-3 rounded-2xl bg-brand-600 p-4 text-white">
          <div className="flex items-center gap-3">
            <PartyPopper className="size-8 shrink-0" />
            <div>
              <p className="font-semibold">Treino concluído! Mandou bem 💪</p>
              <p className="text-sm text-white/85">
                {isTrainer ? "Registrado nos seus treinos." : "Seu treinador já pode ver o que você registrou."}
              </p>
            </div>
          </div>
          {quote && (
            <figure className="rounded-xl bg-white/10 p-3">
              <blockquote className="text-lg leading-snug font-medium">“{quote.text}”</blockquote>
              {quote.signature && <figcaption className="mt-1 text-sm text-white/85">— {quote.signature}</figcaption>}
            </figure>
          )}
        </div>
      )}
      {data.log.finished_at && (
        <ShareWorkoutButton
          logId={data.log.id}
          sessionName={data.log.session_name || "Treino"}
          text={shareText({
            sessionName: data.log.session_name,
            minutes: Math.round((Date.parse(data.log.finished_at) - Date.parse(data.log.started_at)) / 60000),
            sets: data.doneSets,
            records: 0,
          })}
        >
          <Share2 className="size-5" /> Compartilhar no Instagram ou WhatsApp
        </ShareWorkoutButton>
      )}
      {reaction && reaction !== "unavailable" && <ReactionCard emoji={reaction.emoji} message={reaction.message} />}
      <LogDetail data={data} />
    </>
  );
}
