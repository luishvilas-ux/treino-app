"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { initialActionState } from "@/lib/action-state";
import { FormMessage } from "@/components/ui/form-message";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { addGoal, deleteGoal } from "./actions";

export function GoalForm({ exercises, full }: { exercises: { id: string; name: string }[]; full: boolean }) {
  const [state, action] = useActionState(addGoal, initialActionState);
  const [kind, setKind] = useState<"weekly_workouts" | "exercise_load">("weekly_workouts");

  if (full) return <p className="text-sm text-zinc-500">Você já tem 4 metas. Apague uma para criar outra.</p>;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="kind" value={kind} />
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de meta">
        {(
          [
            ["weekly_workouts", "Frequência", "treinos por semana"],
            ["exercise_load", "Carga", "num exercício"],
          ] as const
        ).map(([value, title, sub]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              "rounded-xl border-2 p-3 text-left transition-colors",
              kind === value ? "border-brand-600 bg-brand-50" : "border-zinc-200 bg-surface hover:border-zinc-300",
            )}
          >
            <span className="block font-semibold">{title}</span>
            <span className="text-sm text-zinc-500">{sub}</span>
          </button>
        ))}
      </div>

      {kind === "weekly_workouts" ? (
        <Field label="Quantos treinos por semana?" htmlFor="target-w">
          <Select id="target-w" name="target" defaultValue="3" key="w">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}× por semana
              </option>
            ))}
          </Select>
        </Field>
      ) : exercises.length === 0 ? (
        <p className="rounded-xl bg-zinc-50 p-3 text-sm text-zinc-600">
          Você ainda não tem exercícios numa ficha ativa. Assim que o treinador montar sua ficha, dá para criar metas de carga.
        </p>
      ) : (
        <div className="grid grid-cols-[1fr_7rem] gap-3" key="l">
          <Field label="Exercício" htmlFor="exercise">
            <Select id="exercise" name="exercise_id" required defaultValue="">
              <option value="" disabled>
                Escolha…
              </option>
              {exercises.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Carga (kg)" htmlFor="target-l">
            <Input id="target-l" name="target" inputMode="decimal" placeholder="60" required />
          </Field>
        </div>
      )}

      <FormMessage state={state} />
      <SubmitButton disabled={kind === "exercise_load" && exercises.length === 0} pendingText="Salvando…">
        Criar meta
      </SubmitButton>
    </form>
  );
}

export function DeleteGoalButton({ id, title }: { id: string; title: string }) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        if (!window.confirm(`Apagar a meta "${title}"?`)) return;
        setPending(true);
        await deleteGoal(id);
        setPending(false);
      }}
      className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 disabled:opacity-50"
      aria-label={`Apagar a meta ${title}`}
    >
      <Trash2 className="size-4" />
    </button>
  );
}
