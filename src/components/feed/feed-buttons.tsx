"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserMinus } from "lucide-react";
import { cn } from "@/lib/utils";
import { joinFeed, leaveFeed, removeFromFeed } from "@/app/aluno/feed/actions";

export function JoinFeedButton({ label = "Participar do feed", className }: { label?: string; className?: string }) {
  return (
    <ActionButton run={joinFeed} className={cn("bg-brand-600 text-white hover:bg-brand-700", className)}>
      {label}
    </ActionButton>
  );
}

export function LeaveFeedButton() {
  return (
    <ActionButton
      run={leaveFeed}
      confirmText="Sair do feed? Seus treinos deixam de aparecer para a turma."
      className="border border-zinc-200 bg-surface text-zinc-600 hover:bg-zinc-50"
    >
      Sair do feed
    </ActionButton>
  );
}

export function RemoveMemberButton({ userId, name }: { userId: string; name: string }) {
  return (
    <ActionButton
      run={() => removeFromFeed(userId)}
      confirmText={`Tirar ${name} do feed? Os treinos deixam de aparecer (a pessoa pode entrar de novo).`}
      className="h-9 px-2 text-zinc-500 hover:bg-zinc-100 hover:text-red-600"
      ariaLabel={`Tirar ${name} do feed`}
    >
      <UserMinus className="size-4" />
    </ActionButton>
  );
}

function ActionButton({
  run,
  confirmText,
  className,
  ariaLabel,
  children,
}: {
  run: () => Promise<{ error?: string }>;
  confirmText?: string;
  className?: string;
  ariaLabel?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        aria-label={ariaLabel}
        disabled={pending}
        onClick={() => {
          if (confirmText && !confirm(confirmText)) return;
          setError("");
          start(async () => {
            const r = await run();
            if (r.error) setError(r.error);
            else router.refresh();
          });
        }}
        className={cn("flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium disabled:opacity-60", className)}
      >
        {pending && <Loader2 className="size-4 animate-spin" />}
        {children}
      </button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </span>
  );
}
