"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Check, Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FormMessage } from "@/components/ui/form-message";
import { addExercisesToSession } from "../actions";
import type { LibraryExercise } from "./types";

/** Modal para escolher (vários) exercícios da biblioteca e adicioná-los à sessão. */
export function ExercisePicker({
  open,
  onClose,
  sessionId,
  sessionName,
  library,
  alreadyInSession,
}: {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  sessionName: string;
  library: LibraryExercise[];
  alreadyInSession: Set<string>;
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  // Mantém a ordem de seleção: é a ordem em que entram na sessão.
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const groups = useMemo(
    () => Array.from(new Set(library.map((e) => e.muscle_group))).sort((a, b) => a.localeCompare(b, "pt-BR")),
    [library],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("pt-BR");
    return library.filter(
      (e) =>
        (!group || e.muscle_group === group) &&
        (!term || e.name.toLocaleLowerCase("pt-BR").includes(term) || e.muscle_group.toLocaleLowerCase("pt-BR").includes(term)),
    );
  }, [library, query, group]);

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const close = () => {
    setSelected([]);
    setQuery("");
    setError(undefined);
    onClose();
  };

  const submit = () =>
    startTransition(async () => {
      const result = await addExercisesToSession(sessionId, selected);
      if (result.error) setError(result.error);
      else close();
    });

  return (
    <Modal
      open={open}
      onClose={close}
      title={`Adicionar a ${sessionName}`}
      description="Toque para selecionar. Os exercícios entram na ordem em que você selecionar."
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={selected.length === 0 || pending}>
            <Plus /> Adicionar{selected.length > 0 ? ` (${selected.length})` : ""}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && <FormMessage state={{ error }} />}

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar exercício"
              className="pl-9"
              type="search"
              aria-label="Buscar exercício"
            />
          </div>
          <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Grupo muscular" className="sm:w-44">
            <option value="">Todos os grupos</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        </div>

        {library.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center text-sm text-zinc-500">
            Sua biblioteca de exercícios está vazia.
            <Link href="/treinador/exercicios/banco" className={buttonVariants({ size: "sm" })}>
              Importar do banco de exercícios
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500">Nenhum exercício encontrado.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {filtered.map((e) => {
              const order = selected.indexOf(e.id);
              const isSelected = order >= 0;
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => toggle(e.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors",
                      isSelected ? "border-brand-600 bg-brand-50" : "border-zinc-200 hover:bg-zinc-50",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold",
                        isSelected ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 bg-surface",
                      )}
                    >
                      {isSelected ? order + 1 : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.name}</span>
                      <span className="block text-xs text-zinc-500">{e.muscle_group}</span>
                    </span>
                    {alreadyInSession.has(e.id) && (
                      <span className="flex shrink-0 items-center gap-1 text-xs text-zinc-500">
                        <Check className="size-3.5" /> já na sessão
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <Link href="/treinador/exercicios/novo" target="_blank" className="text-center text-sm text-brand-700 hover:underline">
          Não encontrou? Cadastre um novo exercício (abre em nova aba)
        </Link>
      </div>
    </Modal>
  );
}
