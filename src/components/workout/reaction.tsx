"use client";

import { useActionState, useState } from "react";
import { MessageCircleHeart, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { ActionForm } from "@/components/ui/action-form";
import { FormMessage } from "@/components/ui/form-message";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

const EMOJIS = ["👏", "💪", "🔥", "🏆", "👍", "❤️"];
const QUICK = ["Mandou bem! 👊", "Ótima carga hoje!", "Parabéns pela constância!", "Capriche na execução no próximo."];

/** Professor: reagir com emoji e/ou deixar um recado no treino do aluno. */
export function ReactionForm({
  initial,
  save,
  remove,
}: {
  initial: { emoji: string | null; message: string | null } | null;
  save: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  remove: (prev: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [state, action] = useActionState(save, initialActionState);
  const [emoji, setEmoji] = useState<string | null>(initial?.emoji ?? null);
  const [message, setMessage] = useState(initial?.message ?? "");

  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 font-semibold">
        <MessageCircleHeart className="size-5 text-brand-600" /> Recado para o aluno
      </p>
      <p className="mt-0.5 text-sm text-zinc-500">
        {initial ? "O aluno já recebeu. Se editar, ele vê a versão nova (sem outra notificação)." : "O aluno recebe uma notificação e vê no histórico."}
      </p>
      <form action={action} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="emoji" value={emoji ?? ""} />
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Reação">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={emoji === e}
              aria-label={`Reagir com ${e}`}
              onClick={() => setEmoji(emoji === e ? null : e)}
              className={cn(
                "flex size-11 items-center justify-center rounded-full border text-xl transition",
                emoji === e ? "border-brand-600 bg-brand-50 ring-2 ring-brand-600/20" : "border-zinc-200 bg-surface hover:bg-zinc-50",
              )}
            >
              {e}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setMessage(q)}
              className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700 hover:bg-zinc-200"
            >
              {q}
            </button>
          ))}
        </div>
        <Textarea
          name="message"
          rows={3}
          maxLength={500}
          placeholder="Escreva um recado (opcional)"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-label="Recado"
        />
        <FormMessage state={state} />
        <div className="flex flex-wrap items-center gap-2">
          <SubmitButton pendingText="Enviando..." disabled={!emoji && !message.trim()}>
            {initial ? "Salvar alteração" : "Enviar ao aluno"}
          </SubmitButton>
        </div>
      </form>
      {initial && (
        <ActionForm action={remove} confirm="Remover o recado deste treino?" className="mt-2">
          <SubmitButton variant="ghost" size="sm" className="text-red-600" pendingText="Removendo...">
            <Trash2 /> Remover recado
          </SubmitButton>
        </ActionForm>
      )}
    </Card>
  );
}

/** Aluno: recado do professor no treino. */
export function ReactionCard({ emoji, message }: { emoji: string | null; message: string | null }) {
  return (
    <Card className="flex gap-3 border-brand-200 bg-brand-50 p-4">
      <span className="text-3xl leading-none" aria-hidden>
        {emoji ?? "💬"}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-brand-800">Recado do seu treinador</p>
        {message ? (
          <p className="mt-0.5 whitespace-pre-line text-zinc-800">{message}</p>
        ) : (
          <p className="mt-0.5 text-zinc-700">Reagiu ao seu treino com {emoji}</p>
        )}
      </div>
    </Card>
  );
}
