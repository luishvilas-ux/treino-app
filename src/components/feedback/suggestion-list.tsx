import { AlertTriangle, Info, TriangleAlert } from "lucide-react";
import type { Suggestion } from "@/lib/feedback/core";
import { cn } from "@/lib/utils";

/** Sugestões por regras fixas. Só texto: nenhuma mudança é aplicada na ficha sem o professor. */
export function SuggestionList({ items }: { items: Suggestion[] }) {
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {items.map((s, i) => {
          const Icon = s.tone === "danger" ? AlertTriangle : s.tone === "warning" ? TriangleAlert : Info;
          return (
            <li
              key={i}
              className={cn(
                "flex gap-2 rounded-lg p-2.5 text-sm",
                s.tone === "danger" && "bg-red-50 text-red-900",
                s.tone === "warning" && "bg-amber-50 text-amber-900",
                s.tone === "info" && "bg-zinc-50 text-zinc-700",
              )}
            >
              <Icon className="mt-0.5 size-4 shrink-0" />
              <span>{s.text}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-zinc-500">
        Sugestões geradas por regras fixas a partir das respostas. Nada é alterado na ficha sem a sua decisão.
      </p>
    </div>
  );
}
