"use client";

import { useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Dumbbell, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { cn, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { addSession, deleteSession, moveSession, updateSession } from "../actions";
import { ExercisePicker } from "./exercise-picker";
import { SessionExerciseItem } from "./session-exercise-item";
import { computeGroups } from "@/lib/techniques";
import type { BuilderSession, LibraryExercise } from "./types";

export function PlanBuilder({
  planId,
  sessions,
  library,
}: {
  planId: string;
  sessions: BuilderSession[];
  library: LibraryExercise[];
}) {
  const [selectedId, setSelectedId] = useState<string | undefined>(sessions[0]?.id);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  // Se a sessão selecionada foi removida, volta para a primeira.
  const selected = sessions.find((s) => s.id === selectedId) ?? sessions[0];

  const handleAddSession = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await addSession(planId);
      if (result.error) setError(result.error);
      else if (result.id) setSelectedId(result.id);
    });

  return (
    <div className="flex flex-col gap-4">
      {/* Abas das sessões */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist">
        {sessions.map((s) => {
          const active = s.id === selected?.id;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedId(s.id)}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors",
                active
                  ? "border-brand-600 bg-brand-600 text-white shadow-sm"
                  : "border-zinc-200 bg-surface text-zinc-700 hover:border-zinc-300",
              )}
            >
              {s.name}
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs font-medium tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-zinc-100 text-zinc-500",
                )}
              >
                {s.exercises.length}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={handleAddSession}
          disabled={pending}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-600 hover:border-brand-600 hover:text-brand-700 disabled:opacity-50"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          Sessão
        </button>
      </div>

      {error && <FormMessage state={{ error }} />}

      {selected ? (
        <SessionPanel
          key={selected.id}
          session={selected}
          library={library}
          isFirst={sessions[0]?.id === selected.id}
          isLast={sessions[sessions.length - 1]?.id === selected.id}
        />
      ) : (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-zinc-300 bg-surface px-6 py-12 text-center">
          <p className="font-medium">Esta ficha ainda não tem sessões</p>
          <p className="mt-1 text-sm text-zinc-500">Crie o Treino A para começar a adicionar exercícios.</p>
          <Button className="mt-4" onClick={handleAddSession} disabled={pending}>
            <Plus /> Criar Treino A
          </Button>
        </div>
      )}
    </div>
  );
}

function SessionPanel({
  session,
  library,
  isFirst,
  isLast,
}: {
  session: BuilderSession;
  library: LibraryExercise[];
  isFirst: boolean;
  isLast: boolean;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<ActionState>) =>
    startTransition(async () => {
      setError(undefined);
      const result = await fn();
      if (result.error) setError(result.error);
    });

  const totalSets = session.exercises.reduce((n, e) => n + e.sets, 0);
  const groups = computeGroups(session.exercises);

  return (
    <section className="rounded-xl border border-zinc-200 bg-surface shadow-xs" aria-label={session.name}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 p-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{session.name}</h2>
          <p className="text-sm text-zinc-500">
            {session.description ? `${session.description} · ` : ""}
            {plural(session.exercises.length, "exercício", "exercícios")} · {plural(totalSets, "série", "séries")}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            title="Mover para a esquerda"
            aria-label="Mover sessão para a esquerda"
            disabled={pending || isFirst}
            onClick={() => run(() => moveSession(session.id, "up"))}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="Mover para a direita"
            aria-label="Mover sessão para a direita"
            disabled={pending || isLast}
            onClick={() => run(() => moveSession(session.id, "down"))}
          >
            <ChevronRight />
          </Button>
          <Button variant="ghost" size="icon-sm" title="Renomear sessão" aria-label="Renomear sessão" onClick={() => setEditOpen(true)}>
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="Excluir sessão"
            aria-label="Excluir sessão"
            className="text-red-600 hover:bg-red-50"
            disabled={pending}
            onClick={() => {
              const msg =
                session.exercises.length > 0
                  ? `Excluir "${session.name}" e seus ${session.exercises.length} exercícios?`
                  : `Excluir "${session.name}"?`;
              if (window.confirm(msg)) run(() => deleteSession(session.id));
            }}
          >
            <Trash2 />
          </Button>
        </div>
      </header>

      <div className="flex flex-col gap-3 p-3 sm:p-4">
        {error && <FormMessage state={{ error }} />}

        {session.exercises.length === 0 ? (
          <div className="flex flex-col items-center py-8 text-center text-sm text-zinc-500">
            <Dumbbell className="mb-2 size-6 text-zinc-300" />
            Nenhum exercício nesta sessão.
          </div>
        ) : (
          <ol className="flex flex-col gap-2">
            {session.exercises.map((item, index) => (
              <SessionExerciseItem
                key={item.id}
                item={item}
                index={index}
                group={groups[index]}
                isFirst={index === 0}
                isLast={index === session.exercises.length - 1}
              />
            ))}
          </ol>
        )}

        <Button variant="outline" size="lg" className="w-full border-dashed" onClick={() => setPickerOpen(true)}>
          <Plus /> Adicionar exercícios
        </Button>
      </div>

      <ExercisePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        sessionId={session.id}
        sessionName={session.name}
        library={library}
        alreadyInSession={new Set(session.exercises.map((e) => e.exercise?.id).filter(Boolean) as string[])}
      />

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Editar sessão">
        <SessionForm session={session} onSuccess={() => setEditOpen(false)} />
      </Modal>
    </section>
  );
}

function SessionForm({ session, onSuccess }: { session: BuilderSession; onSuccess: () => void }) {
  const [state, action] = useFormAction(updateSession.bind(null, session.id), onSuccess);
  const fe = state.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state.error ? state : undefined} />
      <Field label="Nome" htmlFor="session-name" error={fe.name}>
        <Input id="session-name" name="name" defaultValue={fieldValue(state, "name", session.name)} placeholder="Treino A" autoFocus />
      </Field>
      <Field label="Foco / descrição (opcional)" htmlFor="session-description" error={fe.description}>
        <Input id="session-description" name="description" defaultValue={fieldValue(state, "description", session.description)} placeholder="Ex.: Peito, ombro e tríceps" />
      </Field>
      <SubmitButton pendingText="Salvando..." className="sm:self-end">
        Salvar
      </SubmitButton>
    </form>
  );
}
