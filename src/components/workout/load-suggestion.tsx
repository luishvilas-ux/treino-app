import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import type { LoadAdvice } from "@/lib/progress/load-advice";
import { cn, formatKg } from "@/lib/utils";

/**
 * Ajuste de carga sugerido a partir do último treino (subir, manter ou baixar).
 * onApply (só no registro do treino): preenche a carga nas séries ainda não feitas.
 */
export function LoadSuggestionNote({
  suggestion,
  className,
  onApply,
}: {
  suggestion: LoadAdvice | null | undefined;
  className?: string;
  onApply?: (load: number) => void;
}) {
  if (!suggestion) return null;
  const { kind, from, to, reps } = suggestion;
  const Icon = kind === "up" ? TrendingUp : kind === "down" ? TrendingDown : Minus;
  return (
    <div
      className={cn(
        "flex items-start gap-1.5 rounded-md px-2.5 py-1.5 text-sm",
        kind === "up" ? "bg-brand-50 text-brand-800" : "bg-amber-50 text-amber-900",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <p className="flex-1">
        {kind === "up" && (
          <>
            Você fez todas as séries com {reps} reps em {formatKg(from)}. <strong>Pode tentar {formatKg(to)}</strong> hoje.
          </>
        )}
        {kind === "hold" && (
          <>
            Da última vez, algumas séries ficaram abaixo de {reps} reps em {formatKg(from)}.{" "}
            <strong>Mantenha {formatKg(to)}</strong> e busque completar as repetições.
          </>
        )}
        {kind === "down" && (
          <>
            Da última vez, {formatKg(from)} ficou pesado (abaixo de {reps} reps). <strong>Experimente {formatKg(to)}</strong> e
            capriche na execução.
          </>
        )}
        {onApply && kind !== "hold" && (
          <>
            {" "}
            <button
              type="button"
              onClick={() => onApply(to)}
              className="font-medium underline underline-offset-2"
            >
              Usar {formatKg(to)}
            </button>
          </>
        )}
      </p>
    </div>
  );
}
