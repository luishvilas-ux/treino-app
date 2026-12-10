import Link from "next/link";
import { TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { Amount } from "@/components/layout/ui-prefs";
import { percentChange } from "@/lib/money";
import { cn } from "@/lib/utils";

export function Kpi({
  label, value, icon: Icon, previous, goodWhenUp = true, hint, href, tone,
}: {
  label: string; value: number; icon: LucideIcon; previous?: number; goodWhenUp?: boolean;
  hint?: React.ReactNode; href?: string; tone?: "danger" | "default";
}) {
  const change = previous !== undefined ? percentChange(value, previous) : null;
  const up = change !== null && change > 0;
  const good = change === null || change === 0 ? null : up === goodWhenUp;
  const body = (
    <div className={cn("flex h-full flex-col gap-1 rounded-2xl border border-zinc-200 bg-surface p-4 shadow-xs", href && "hover:border-brand-200")}>
      <div className="flex items-center justify-between text-sm text-zinc-500">
        <span>{label}</span>
        <Icon className={cn("size-4", tone === "danger" ? "text-red-600" : "text-zinc-400")} />
      </div>
      <Amount value={value} className={cn("text-xl font-semibold tracking-tight sm:text-2xl", tone === "danger" && value > 0 && "text-red-700")} />
      {change !== null && (
        <span className={cn("flex items-center gap-1 text-xs", good ? "text-brand-700" : "text-red-700")}>
          {up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
          {up ? "+" : ""}{change.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% vs. período anterior
        </span>
      )}
      {hint && <span className="text-xs text-zinc-500">{hint}</span>}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}
