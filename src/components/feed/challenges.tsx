import "server-only";
import { Flag, Trophy } from "lucide-react";
import { getChallengeBoard, getChallenges, type Challenge } from "@/lib/goals-data";
import { challengeStatus } from "@/lib/goals";
import { firstName } from "@/lib/feed";
import { cn, formatDate, todayBR } from "@/lib/utils";
import type { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/ui/avatar";
import { ChallengeForm, DeleteChallengeButton } from "@/components/feed/challenge-form";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Desafios da turma no topo do feed. Treinador cria e apaga. */
export async function Challenges({ supabase, isTrainer }: { supabase: Supabase; isTrainer: boolean }) {
  const list = await getChallenges(supabase);
  if (list === "unavailable") return null;
  const today = todayBR();
  const boards = await Promise.all(list.map((c) => getChallengeBoard(supabase, c.id)));

  if (!list.length && !isTrainer) return null;
  return (
    <section className="flex flex-col gap-3" aria-label="Desafios da turma">
      {list.map((c, i) => (
        <ChallengeCard key={c.id} challenge={c} board={boards[i]} today={today} isTrainer={isTrainer} />
      ))}
      {isTrainer && list.length < 5 && <ChallengeForm today={today} />}
    </section>
  );
}

function ChallengeCard({
  challenge: c,
  board,
  today,
  isTrainer,
}: {
  challenge: Challenge;
  board: Awaited<ReturnType<typeof getChallengeBoard>>;
  today: string;
  isTrainer: boolean;
}) {
  const me = board.find((r) => r.is_me);
  const st = challengeStatus(c, me?.workouts ?? 0, today);
  const finishers = board.filter((r) => r.workouts >= c.target).length;
  const top = c.show_ranking ? board.slice(0, 5) : [];

  return (
    <div className="motion-fade-up overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-sm">
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-white/15">
              <Flag className="size-4.5" />
            </span>
            <div>
              <p className="text-xs font-medium tracking-wide text-white/80 uppercase">Desafio da turma</p>
              <h2 className="leading-tight font-bold">{c.title}</h2>
            </div>
          </div>
          {isTrainer && <DeleteChallengeButton id={c.id} title={c.title} />}
        </div>
        <p className="mt-2 text-sm text-white/85">
          {c.target} treinos de {formatDate(c.starts_on)} a {formatDate(c.ends_on)} ·{" "}
          {st.state === "soon" ? "começa em breve" : st.daysLeft === 0 ? "último dia!" : `faltam ${st.daysLeft} dias`}
        </p>

        {me && (
          <div className="mt-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">Você: {me.workouts}/{c.target}</span>
              <span className="text-white/85">{st.done ? "Desafio cumprido! 🏆" : `faltam ${st.left}`}</span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/20">
              <div
                className={cn("bar-grow h-full rounded-full", st.done ? "bg-amber-300" : "bg-white")}
                style={{ width: `${Math.max(st.ratio * 100, me.workouts ? 4 : 0)}%` }}
              />
            </div>
          </div>
        )}
        {!me && !isTrainer && <p className="mt-3 text-sm text-white/85">Participe do feed para entrar no desafio.</p>}
      </div>

      {top.length > 0 && (
        <ol className="divide-y divide-zinc-100 bg-surface text-zinc-900">
          {top.map((r, i) => (
            <li key={r.user_id} className={cn("flex items-center gap-3 px-4 py-2", r.is_me && "bg-brand-50")}>
              <span className="w-5 text-center text-sm font-bold text-zinc-400 tabular-nums">{i + 1}</span>
              <Avatar name={r.full_name} id={r.user_id} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {firstName(r.full_name)}
                {r.is_me && <span className="font-normal text-zinc-500"> · você</span>}
              </span>
              <span className="flex items-center gap-1 text-sm tabular-nums">
                {r.workouts >= c.target && <Trophy className="size-3.5 text-amber-500" aria-label="cumpriu" />}
                {r.workouts}
              </span>
            </li>
          ))}
          {board.length > top.length && (
            <li className="px-4 py-2 text-center text-xs text-zinc-500">
              {board.length} participantes · {finishers} já {finishers === 1 ? "cumpriu" : "cumpriram"}
            </li>
          )}
        </ol>
      )}
    </div>
  );
}
