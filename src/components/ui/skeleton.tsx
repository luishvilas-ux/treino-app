import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-zinc-200/70", className)} />;
}

const WIDTHS = ["w-2/3", "w-1/2", "w-3/4", "w-2/5", "w-3/5"];

/** Um cartão "fantasma" com título e linhas, no formato dos cartões reais. */
export function CardSkeleton({ lines = 2, index = 0, className }: { lines?: number; index?: number; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-xl border border-zinc-200 bg-surface p-4", className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton className={cn("h-4", WIDTHS[index % WIDTHS.length])} />
        {Array.from({ length: lines - 1 }).map((_, i) => (
          <Skeleton key={i} className={cn("h-3", WIDTHS[(index + i + 2) % WIDTHS.length])} />
        ))}
      </div>
      <Skeleton className="size-5 shrink-0 rounded-full" />
    </div>
  );
}

/** Placeholder genérico para listas enquanto os dados carregam. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }).map((_, i) => (
        <CardSkeleton key={i} index={i} />
      ))}
    </div>
  );
}

/** Fileira de números (cartões de resumo). */
export function StatsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-surface p-4">
          <Skeleton className="size-5 rounded-md" />
          <Skeleton className="h-6 w-10" />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

/** Tela de registro de treino: cabeçalho + exercício com séries. */
export function WorkoutSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando">
      <div className="flex items-end justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-6 w-32" />
        </div>
        <Skeleton className="h-7 w-20" />
      </div>
      <Skeleton className="h-2 w-full rounded-full" />
      {Array.from({ length: 2 }).map((_, k) => (
        <div key={k} className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-surface p-4">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-5 w-3/4" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-16 rounded-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-4 w-4" />
              <Skeleton className="h-11 flex-1" />
              <Skeleton className="h-11 flex-1" />
              <Skeleton className="size-11" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
