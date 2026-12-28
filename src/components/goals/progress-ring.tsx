import { cn } from "@/lib/utils";

/** Anel de progresso (0 a 1) com um texto curto no meio. */
export function ProgressRing({
  ratio,
  label,
  size = 76,
  stroke = 7,
  done,
  className,
}: {
  ratio: number;
  label: string;
  size?: number;
  stroke?: number;
  done?: boolean;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - Math.max(0, Math.min(1, ratio)));
  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-zinc-100" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className={cn("ring-fill", done ? "stroke-amber-500" : "stroke-brand-600")}
          style={{ "--ring-c": c } as React.CSSProperties}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center px-1 text-center text-sm leading-tight font-bold tabular-nums">
        {label}
      </span>
    </div>
  );
}
