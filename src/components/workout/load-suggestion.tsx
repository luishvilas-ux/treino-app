import { TrendingUp } from "lucide-react";
import { cn, formatKg } from "@/lib/utils";

/** "Pode subir para 42 kg" — mostrado quando o aluno completou tudo no último treino. */
export function LoadSuggestionNote({
  suggestion,
  className,
}: {
  suggestion: { from: number; to: number; reps: number } | null | undefined;
  className?: string;
}) {
  if (!suggestion) return null;
  return (
    <p className={cn("flex items-start gap-1.5 rounded-md bg-brand-50 px-2.5 py-1.5 text-sm text-brand-800", className)}>
      <TrendingUp className="mt-0.5 size-4 shrink-0" />
      <span>
        Você fez todas as séries com {suggestion.reps} reps em {formatKg(suggestion.from)}.{" "}
        <strong>Pode tentar {formatKg(suggestion.to)}</strong> hoje.
      </span>
    </p>
  );
}
