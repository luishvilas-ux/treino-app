import "server-only";
import Link from "next/link";
import { ChevronRight, Flame, MessageCircle, Users } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { getFeedPosts, getFeedState, firstName } from "@/lib/feed";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { relativeDay } from "@/lib/utils";

/** Prévia do feed no Início: convite para participar ou os 2 treinos mais recentes. */
export async function FeedTeaser() {
  const { profile, supabase, isTrainer } = await requireAthlete();
  const state = await getFeedState(supabase, profile.id);
  if (state === "unavailable") return null;

  if (!state.member && !isTrainer) {
    return (
      <Link href="/aluno/feed">
        <Card className="flex items-center gap-3 p-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <Users className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Feed da turma</span>
            <span className="block text-sm text-zinc-500">Veja e comente os treinos de quem treina com você</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-zinc-300" />
        </Card>
      </Link>
    );
  }

  const posts = await getFeedPosts(supabase, null, 2);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Feed da turma</h2>
        <Link href="/aluno/feed" className="text-sm text-brand-700">
          Ver feed
        </Link>
      </div>
      <Card className="divide-y divide-zinc-100">
        {posts.length === 0 ? (
          <p className="p-4 text-sm text-zinc-500">Nenhum treino no feed ainda. Os próximos aparecem aqui.</p>
        ) : (
          posts.map((p) => (
            <Link key={p.log_id} href={`/aluno/feed#t-${p.log_id}`} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={p.author_name} id={p.author_id} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  <span className="font-medium">{p.is_mine ? "Você" : firstName(p.author_name)}</span> treinou {p.session_name}
                  {p.records > 0 && " 🏆"}
                </p>
                <p className="text-xs text-zinc-500">{relativeDay(p.finished_at)}</p>
              </div>
              <span className="flex shrink-0 items-center gap-2 text-xs text-zinc-500">
                <span className="flex items-center gap-0.5">
                  <Flame className="size-3.5" /> {p.likes}
                </span>
                <span className="flex items-center gap-0.5">
                  <MessageCircle className="size-3.5" /> {p.comments}
                </span>
              </span>
            </Link>
          ))
        )}
      </Card>
    </section>
  );
}
