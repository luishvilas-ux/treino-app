"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type ChecklistItem = { key: string; title: string; hint: string; href: string; done: boolean };

const KEY = "primeiros-passos-treinador-fechado";

export function TrainerChecklist({ items }: { items: ChecklistItem[] }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setHidden(!!localStorage.getItem(KEY));
      } catch {
        setHidden(false);
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);
  if (hidden) return null;
  const done = items.filter((i) => i.done).length;

  return (
    <Card className="mt-6 p-4">
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <p className="font-semibold">Primeiros passos</p>
          <p className="text-sm text-zinc-500">
            {done} de {items.length} concluídos
          </p>
        </div>
        <button
          type="button"
          aria-label="Fechar primeiros passos"
          onClick={() => {
            localStorage.setItem(KEY, "1");
            setHidden(true);
          }}
          className="-m-1 rounded p-1 text-zinc-400 hover:bg-zinc-100"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100">
        <div className="h-full rounded-full bg-brand-500" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul className="mt-1 divide-y divide-zinc-100">
        {items.map((i) => (
          <li key={i.key}>
            <Link href={i.href} className="flex items-center gap-3 py-2.5">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border",
                  i.done ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 bg-surface",
                )}
              >
                {i.done && <Check className="size-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block font-medium", i.done && "text-zinc-400 line-through")}>{i.title}</span>
                {!i.done && <span className="block text-sm text-zinc-500">{i.hint}</span>}
              </span>
              {!i.done && <ChevronRight className="size-4 shrink-0 text-zinc-300" />}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
