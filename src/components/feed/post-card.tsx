"use client";

import { useState, useTransition } from "react";
import { Clock, Dumbbell, Flame, ListChecks, MessageCircle, Send, Share2, Trash2, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { FeedComment, FeedPost } from "@/lib/database.types";
import { addComment, deleteComment, listComments, toggleLike } from "@/app/aluno/feed/actions";
import { ShareWorkoutButton } from "@/components/feed/share-workout";

function duration(min: number) {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
}

/** Um treino no feed: quem treinou, o resumo, a curtida 🔥 e os comentários. */
export function FeedPostCard({ post, when }: { post: FeedPost; when: string }) {
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likes);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<FeedComment[] | null>(null);
  const [count, setCount] = useState(post.comments);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function like() {
    const next = !liked;
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    start(async () => {
      const r = await toggleLike(post.log_id, next);
      if (r.error) {
        setLiked(!next);
        setLikes((n) => n + (next ? -1 : 1));
        setError(r.error);
      }
    });
  }

  function toggleComments() {
    const next = !open;
    setOpen(next);
    if (next && comments === null) {
      start(async () => {
        const list = await listComments(post.log_id);
        setComments(list);
        setCount(list.length);
      });
    }
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setError("");
    start(async () => {
      const r = await addComment(post.log_id, text);
      if (r.error) return setError(r.error);
      setText("");
      if (r.comments) {
        setComments(r.comments);
        setCount(r.comments.length);
      }
    });
  }

  function remove(id: string) {
    if (!confirm("Apagar este comentário?")) return;
    start(async () => {
      const r = await deleteComment(id, post.log_id);
      if (r.error) return setError(r.error);
      if (r.comments) {
        setComments(r.comments);
        setCount(r.comments.length);
      }
    });
  }

  return (
    <Card id={`t-${post.log_id}`} className="scroll-mt-20 p-4">
      <div className="flex items-center gap-3">
        <Avatar name={post.author_name} id={post.author_id} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {post.author_name}
            {post.is_mine && <span className="font-normal text-zinc-500"> · você</span>}
          </p>
          <p className="truncate text-sm text-zinc-500">
            Treinou <span className="font-medium text-zinc-700">{post.session_name}</span> · {when}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <Chip icon={<Clock />}>{duration(post.duration_min)}</Chip>
        <Chip icon={<Dumbbell />}>
          {post.exercises} {post.exercises === 1 ? "exercício" : "exercícios"}
        </Chip>
        <Chip icon={<ListChecks />}>
          {post.sets_done} {post.sets_done === 1 ? "série" : "séries"}
        </Chip>
        {post.records > 0 && (
          <Chip icon={<Trophy />} highlight>
            {post.records} {post.records === 1 ? "recorde" : "recordes"}
          </Chip>
        )}
      </div>

      <div className="mt-3 flex items-center gap-1 border-t border-zinc-100 pt-2">
        <button
          type="button"
          onClick={like}
          aria-pressed={liked}
          className={cn(
            "flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap",
            liked ? "text-orange-600" : "text-zinc-600 hover:bg-zinc-100",
          )}
        >
          <Flame className={cn("size-5", liked && "fill-orange-500")} />
          {likes > 0 ? likes : ""} <span className="sr-only">curtidas</span>
          {likes === 0 && "Curtir"}
        </button>
        <button
          type="button"
          onClick={toggleComments}
          aria-expanded={open}
          className="flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-zinc-600 hover:bg-zinc-100"
        >
          <MessageCircle className="size-5" />
          {count > 0 ? `${count} ${count === 1 ? "comentário" : "comentários"}` : "Comentar"}
        </button>
        {post.is_mine && (
          <ShareWorkoutButton logId={post.log_id} sessionName={post.session_name} className="ml-auto" compact>
            <Share2 className="size-5" /> Compartilhar
          </ShareWorkoutButton>
        )}
      </div>

      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}

      {open && (
        <div className="mt-2 space-y-3">
          {comments === null ? (
            <p className="text-sm text-zinc-500">Carregando…</p>
          ) : comments.length === 0 ? (
            <p className="text-sm text-zinc-500">Seja o primeiro a comentar.</p>
          ) : (
            <ul className="space-y-2.5">
              {comments.map((c) => (
                <li key={c.id} className="flex gap-2">
                  <Avatar name={c.author_name} id={c.author_id} size="sm" />
                  <div className="min-w-0 flex-1 rounded-xl bg-zinc-100 px-3 py-2">
                    <p className="text-xs font-semibold">{c.author_name}</p>
                    <p className="text-sm break-words whitespace-pre-line">{c.body}</p>
                  </div>
                  {c.can_delete && (
                    <button
                      type="button"
                      onClick={() => remove(c.id)}
                      className="self-center rounded-lg p-2 text-zinc-400 hover:bg-zinc-100 hover:text-red-600"
                      aria-label={`Apagar comentário de ${c.author_name}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={send} className="flex items-center gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="Escreva um comentário…"
              aria-label="Comentário"
              className="h-10 min-w-0 flex-1 rounded-full border border-zinc-300 bg-surface px-4 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            <button
              type="submit"
              disabled={pending || !text.trim()}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white disabled:opacity-40"
              aria-label="Enviar comentário"
            >
              <Send className="size-4" />
            </button>
          </form>
        </div>
      )}
    </Card>
  );
}

function Chip({ icon, children, highlight }: { icon: React.ReactElement; children: React.ReactNode; highlight?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 [&>svg]:size-4",
        highlight ? "bg-amber-100 font-medium text-amber-800" : "bg-zinc-100 text-zinc-700",
      )}
    >
      {icon}
      {children}
    </span>
  );
}
