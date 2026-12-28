"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { FormMessage } from "@/components/ui/form-message";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { createChallenge, deleteChallenge } from "@/app/aluno/feed/actions";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Sugestão: o mês corrente inteiro, 12 treinos. */
function monthDefaults(today: string) {
  const [y, m] = today.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    title: `${MONTHS[m - 1]}: 12 treinos`,
    start: today,
    end: `${y}-${String(m).padStart(2, "0")}-${String(last).padStart(2, "0")}`,
  };
}

export function ChallengeForm({ today }: { today: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(createChallenge, initialActionState);
  const d = monthDefaults(today);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 p-3 text-sm font-medium text-zinc-600 hover:border-brand-600 hover:text-brand-700"
      >
        <Plus className="size-4" /> Criar desafio para a turma
      </button>
    );
  }

  return (
    <form action={action} className="motion-fade-up flex flex-col gap-3 rounded-xl border border-zinc-200 bg-surface p-4">
      <h3 className="font-semibold">Novo desafio</h3>
      <Field label="Nome" htmlFor="ch-title">
        <Input id="ch-title" name="title" defaultValue={d.title} maxLength={60} required />
      </Field>
      <Field label="Meta (treinos no período)" htmlFor="ch-target" className="max-w-40">
        <Input id="ch-target" name="target" type="number" min={1} max={60} defaultValue={12} required />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Início" htmlFor="ch-start">
          <Input id="ch-start" name="starts_on" type="date" defaultValue={d.start} required />
        </Field>
        <Field label="Fim" htmlFor="ch-end">
          <Input id="ch-end" name="ends_on" type="date" defaultValue={d.end} required />
        </Field>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="show_ranking" defaultChecked className="mt-0.5 size-4 accent-brand-600" />
        <span>
          Mostrar ranking para a turma
          <span className="block text-zinc-500">Desligado, cada pessoa vê só o próprio progresso.</span>
        </span>
      </label>
      <FormMessage state={state} />
      <div className="flex gap-2">
        <SubmitButton pendingText="Criando…">Criar desafio</SubmitButton>
        <button type="button" onClick={() => setOpen(false)} className="px-3 text-sm text-zinc-500">
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function DeleteChallengeButton({ id, title }: { id: string; title: string }) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        if (!window.confirm(`Apagar o desafio "${title}"?`)) return;
        setPending(true);
        await deleteChallenge(id);
        setPending(false);
      }}
      className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-50"
      aria-label={`Apagar o desafio ${title}`}
    >
      <Trash2 className="size-4" />
    </button>
  );
}
