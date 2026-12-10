"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { addMonths } from "@/lib/dates";
import type { Period } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Seleção de mês, ano ou período personalizado (estado na URL). */
export function PeriodPicker({ period }: { period: Period }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [custom, setCustom] = useState(period.kind === "custom");

  const go = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    ["mes", "ano", "de", "ate"].forEach((k) => p.delete(k));
    Object.entries(next).forEach(([k, v]) => v && p.set(k, v));
    router.push(p.size ? `${pathname}?${p}` : pathname, { scroll: false });
  };

  const step = (dir: number) => {
    if (period.kind === "year") go({ ano: String(Number(period.start.slice(0, 4)) + dir) });
    else go({ mes: addMonths(period.start, dir).slice(0, 7) });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-surface">
        {period.kind !== "custom" && (
          <button type="button" onClick={() => step(-1)} className="p-2 text-zinc-500 hover:text-zinc-900" aria-label="Período anterior">
            <ChevronLeft className="size-4" />
          </button>
        )}
        <span className="min-w-36 px-1 text-center text-sm font-medium">{period.label}</span>
        {period.kind !== "custom" && (
          <button type="button" onClick={() => step(1)} className="p-2 text-zinc-500 hover:text-zinc-900" aria-label="Próximo período">
            <ChevronRight className="size-4" />
          </button>
        )}
      </div>
      <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-sm">
        {[
          { k: "month", label: "Mês", on: () => { setCustom(false); go({ mes: period.start.slice(0, 7) }); } },
          { k: "year", label: "Ano", on: () => { setCustom(false); go({ ano: period.start.slice(0, 4) }); } },
          { k: "custom", label: "Período", on: () => setCustom(true) },
        ].map((o) => (
          <button key={o.k} type="button" onClick={o.on}
            className={cn("rounded-md px-2.5 py-1 font-medium text-zinc-600", (custom ? "custom" : period.kind) === o.k && "bg-surface text-zinc-900 shadow-xs")}>
            {o.label}
          </button>
        ))}
      </div>
      {custom && (
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            go({ de: String(f.get("de")), ate: String(f.get("ate")) });
          }}
        >
          <input type="date" name="de" defaultValue={period.start} aria-label="De" className="h-9 rounded-lg border border-zinc-300 bg-surface px-2 text-sm" required />
          <span className="text-sm text-zinc-500">a</span>
          <input type="date" name="ate" defaultValue={period.end} aria-label="Até" className="h-9 rounded-lg border border-zinc-300 bg-surface px-2 text-sm" required />
          <button className="h-9 rounded-lg bg-brand-600 px-3 text-sm font-medium text-white">Aplicar</button>
        </form>
      )}
    </div>
  );
}
