import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { EyeOff, Lock, MessageCircle, Users } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { FEED_PAGE, getFeedMembers, getFeedPosts, getFeedState } from "@/lib/feed";
import { relativeDay } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { FeedPostCard } from "@/components/feed/post-card";
import { JoinFeedButton, LeaveFeedButton, RemoveMemberButton } from "@/components/feed/feed-buttons";
import { Challenges } from "@/components/feed/challenges";

export const metadata: Metadata = { title: "Feed da turma" };

export default function FeedPage({ searchParams }: PageProps<"/aluno/feed">) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Feed da turma</h1>
        <p className="text-sm text-zinc-500">Os treinos de quem treina com o mesmo treinador.</p>
      </div>
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Feed({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ profile, supabase, isTrainer }, query] = await Promise.all([requireAthlete(), searchParams]);
  const state = await getFeedState(supabase, profile.id);

  if (state === "unavailable") {
    return (
      <EmptyState
        icon={Users}
        title="Feed ainda não ativado"
        description={
          isTrainer
            ? "Rode a migração 008 no Supabase (SQL Editor → colar → Run) para liberar o feed."
            : "Seu treinador ainda vai liberar o feed da turma."
        }
      />
    );
  }

  if (!state.member && !isTrainer) return <JoinCard />;

  const before = typeof query.antes === "string" && !Number.isNaN(Date.parse(query.antes)) ? query.antes : null;
  const [posts, members] = await Promise.all([
    getFeedPosts(supabase, before),
    isTrainer ? getFeedMembers(supabase) : Promise.resolve([]),
  ]);

  return (
    <>
      {!before && <Challenges supabase={supabase} isTrainer={isTrainer} />}
      {posts.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title={before ? "Não há treinos mais antigos" : "Nenhum treino no feed ainda"}
          description="Os treinos concluídos de quem participa aparecem aqui."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {posts.map((p) => (
            <FeedPostCard key={p.log_id} post={p} when={relativeDay(p.finished_at)} />
          ))}
        </div>
      )}

      <div className="flex justify-center gap-4 text-sm">
        {before && (
          <Link href="/aluno/feed" className="font-medium text-brand-700">
            Voltar ao início
          </Link>
        )}
        {posts.length === FEED_PAGE && (
          <Link href={`/aluno/feed?antes=${encodeURIComponent(posts[posts.length - 1].finished_at)}`} className="font-medium text-brand-700">
            Ver treinos mais antigos
          </Link>
        )}
      </div>

      {isTrainer && (
        <Card className="p-4">
          <h2 className="font-semibold">Quem participa ({members.length})</h2>
          <p className="text-sm text-zinc-500">Você vê o feed e pode apagar qualquer comentário. Só os seus alunos veem.</p>
          {members.length > 0 && (
            <ul className="mt-3 divide-y divide-zinc-100">
              {members.map((m) => (
                <li key={m.user_id} className="flex items-center gap-3 py-2">
                  <Avatar name={m.name} id={m.user_id} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {m.name}
                    {m.user_id === profile.id && <span className="text-zinc-500"> · você</span>}
                  </span>
                  {m.user_id !== profile.id && <RemoveMemberButton userId={m.user_id} name={m.name} />}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3">
            {state.member ? <LeaveFeedButton /> : <JoinFeedButton label="Mostrar meus treinos também" />}
          </div>
        </Card>
      )}

      {!isTrainer && (
        <div className="flex flex-col items-center gap-1 pt-2 text-center text-xs text-zinc-500">
          <p>No feed nunca aparecem dores, observações, peso, medidas ou fotos.</p>
          <LeaveFeedButton />
        </div>
      )}
    </>
  );
}

function JoinCard() {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
        <Users className="size-6" />
      </div>
      <div>
        <h2 className="text-lg font-semibold">Treine junto com a turma</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Veja os treinos de quem treina com o seu treinador, mande um 🔥 e comente. Você só entra se quiser.
        </p>
      </div>
      <ul className="space-y-2 text-sm text-zinc-700">
        <li className="flex gap-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-brand-700" />
          Só os alunos do seu treinador e o próprio treinador veem.
        </li>
        <li className="flex gap-2">
          <Users className="mt-0.5 size-4 shrink-0 text-brand-700" />
          Aparece: seu nome, o treino, o dia, a duração, quantos exercícios e séries e seus recordes.
        </li>
        <li className="flex gap-2">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-brand-700" />
          Nunca aparecem: dores, observações, peso, medidas, fotos ou avaliações. Só os treinos feitos depois de entrar.
        </li>
      </ul>
      <JoinFeedButton />
      <p className="text-center text-xs text-zinc-500">Você pode sair quando quiser.</p>
    </Card>
  );
}
