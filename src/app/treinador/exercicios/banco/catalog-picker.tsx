"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Check, ChevronDown, Download, Film, Loader2, Search } from "lucide-react";
import { EXERCISE_CATALOG, normalizeName } from "@/lib/exercise-catalog";
import type { ActionState } from "@/lib/action-state";
import { MUSCLE_GROUPS, cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FormMessage } from "@/components/ui/form-message";
import { importCatalogExercises, syncCatalogVideos } from "../actions";
import { VideoButton } from "@/components/workout/video-button";

export function CatalogPicker({ owned }: { owned: string[] }) {
  const ownedSet = useMemo(() => new Set(owned), [owned]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<ActionState>({});
  const [pending, startTransition] = useTransition();

  const q = normalizeName(query);
  const groups = MUSCLE_GROUPS.map((group) => ({
    group,
    items: EXERCISE_CATALOG.filter(
      (e) => e.muscle_group === group && (!q || normalizeName(e.name).includes(q)),
    ),
  })).filter((g) => g.items.length);

  const isOwned = (name: string) => ownedSet.has(normalizeName(name));
  const toggle = (name: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  const toggleGroup = (names: string[], select: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const n of names) {
        if (select) next.add(n);
        else next.delete(n);
      }
      return next;
    });
  const toggleOpen = (group: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  const withVideo = EXERCISE_CATALOG.filter((e) => e.video).length;
  const ownedWithVideo = EXERCISE_CATALOG.some((e) => e.video && isOwned(e.name));

  function syncVideos() {
    setResult({});
    startTransition(async () => setResult(await syncCatalogVideos()));
  }

  const available = EXERCISE_CATALOG.filter((e) => !isOwned(e.name)).map((e) => e.name);
  const count = selected.size;

  function importSelected(names: string[]) {
    setResult({});
    startTransition(async () => {
      const res = await importCatalogExercises(names);
      setResult(res);
      if (!res.error) setSelected(new Set());
    });
  }

  return (
    <div className="flex flex-col gap-4 pb-24">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar exercício..."
            className="pl-9"
            aria-label="Buscar exercício"
          />
        </div>
        {available.length > 0 && (
          <Button variant="outline" onClick={() => importSelected(available)} disabled={pending}>
            <Download /> Importar todos ({available.length})
          </Button>
        )}
      </div>

      {ownedWithVideo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm text-brand-900">
          <span className="flex items-center gap-2">
            <Film className="size-4 shrink-0" /> {withVideo} exercícios do banco têm vídeo de execução (curto, sem áudio).
          </span>
          <Button size="sm" variant="outline" onClick={syncVideos} disabled={pending}>
            Colocar vídeos nos que já importei
          </Button>
        </div>
      )}

      <FormMessage state={result} />
      {result.success && (
        <Link href="/treinador/exercicios" className="-mt-2 text-sm text-brand-700 hover:underline">
          Ver minha biblioteca →
        </Link>
      )}

      {groups.length === 0 && <p className="py-8 text-center text-sm text-zinc-500">Nenhum exercício encontrado.</p>}

      {groups.map(({ group, items }) => {
        const selectable = items.filter((e) => !isOwned(e.name)).map((e) => e.name);
        const allSelected = selectable.length > 0 && selectable.every((n) => selected.has(n));
        const ownedCount = items.length - selectable.length;
        const expanded = Boolean(q) || open.has(group);
        const selectedInGroup = selectable.filter((n) => selected.has(n)).length;
        return (
          <Card key={group} className="overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3">
              <button
                type="button"
                onClick={() => toggleOpen(group)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                aria-expanded={expanded}
              >
                <ChevronDown className={cn("size-4 shrink-0 text-zinc-400 transition-transform", !expanded && "-rotate-90")} />
                <span className="font-semibold">{group}</span>
                <span className="text-sm text-zinc-500">
                  {items.length}
                  {ownedCount ? ` · ${ownedCount} na biblioteca` : ""}
                  {selectedInGroup ? ` · ${selectedInGroup} selecionado${selectedInGroup > 1 ? "s" : ""}` : ""}
                </span>
              </button>
              {selectable.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => toggleGroup(selectable, !allSelected)}>
                  {allSelected ? "Desmarcar" : "Marcar todos"}
                </Button>
              )}
            </div>
            {expanded && (
              <ul className="divide-y divide-zinc-100 border-t border-zinc-100">
                {items.map((e) => {
                  const have = isOwned(e.name);
                  const checked = selected.has(e.name);
                  return (
                    <li key={e.name}>
                      <label
                        className={cn(
                          "flex items-start gap-3 px-4 py-3",
                          have ? "opacity-60" : "cursor-pointer hover:bg-zinc-50",
                          checked && "bg-brand-50",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="mt-1 size-4 accent-brand-600"
                          checked={have || checked}
                          disabled={have}
                          onChange={() => toggle(e.name)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2 font-medium">
                            {e.name}
                            {have && (
                              <Badge tone="success">
                                <Check className="size-3" /> Na biblioteca
                              </Badge>
                            )}
                          </span>
                          <span className="mt-0.5 block text-sm text-zinc-500">{e.tips}</span>
                        </span>
                        {e.video && <VideoButton url={e.video} title={e.name} className="shrink-0" />}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      })}

      {count > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-30 px-4 md:bottom-6 md:pl-64">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-2xl bg-zinc-900 p-3 pl-5 text-white shadow-xl">
            <span className="text-sm">
              {count} {count === 1 ? "selecionado" : "selecionados"}
            </span>
            <button
              type="button"
              onClick={() => importSelected([...selected])}
              disabled={pending}
              className={buttonVariants({ className: "bg-brand-500 hover:bg-brand-600" })}
            >
              {pending ? <Loader2 className="animate-spin" /> : <Download />}
              Adicionar à biblioteca
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
