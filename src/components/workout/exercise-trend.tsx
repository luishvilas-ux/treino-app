"use client";

import { useState } from "react";
import { LineChart, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { trendGeometry, type RecentLoad } from "@/lib/workout/trend";
import { cn, formatKg } from "@/lib/utils";

const W = 320;
const H = 120;

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

/** Nome do exercício; tocando, abre a evolução das últimas cargas. */
export function ExerciseTrend({ name, recent }: { name: string; recent: RecentLoad[] }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const g = trendGeometry(recent, W, H, 14);

  if (!g) return <h2 className="text-base font-semibold leading-snug">{name}</h2>;

  const sel = active ?? g.points.length - 1;
  const point = g.points[sel];
  const Arrow = g.direction === "up" ? TrendingUp : g.direction === "down" ? TrendingDown : Minus;

  return (
    <>
      <h2 className="text-base font-semibold leading-snug">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group inline-flex items-center gap-1.5 text-left hover:text-brand-700"
          aria-label={`${name}: ver evolução das cargas`}
        >
          {name}
          <LineChart className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
        </button>
      </h2>

      <Modal open={open} onClose={() => setOpen(false)} title={name} description={`Maior carga nos últimos ${g.points.length} treinos`}>
        <div className="space-y-4 p-4 sm:px-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-3xl font-bold tabular-nums">{formatKg(point.load)}</p>
              <p className="text-sm text-zinc-500">
                {shortDate(point.date)}
                {point.reps ? ` · ${point.reps} reps` : ""}
              </p>
            </div>
            {g.points.length > 1 && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium",
                  g.direction === "up" && "bg-brand-50 text-brand-700",
                  g.direction === "down" && "bg-amber-50 text-amber-800",
                  g.direction === "flat" && "bg-zinc-100 text-zinc-600",
                )}
              >
                <Arrow className="size-4" aria-hidden="true" />
                {g.direction === "flat" ? "Mesma carga" : `${g.diff > 0 ? "+" : ""}${formatKg(g.diff)}`}
              </span>
            )}
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={`Evolução de carga no ${name}`}>
            {/* linha de base (menor carga) */}
            <line x1={0} x2={W} y1={H - 1} y2={H - 1} className="stroke-zinc-200" strokeWidth={1} />
            {g.points.length > 1 && (
              <polyline
                points={g.points.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                className="stroke-brand-600"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
            {active !== null && <line x1={point.x} x2={point.x} y1={0} y2={H} className="stroke-zinc-300" strokeDasharray="3 3" />}
            {g.points.map((p, i) => (
              <g key={p.date + i}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={i === sel ? 6 : 4.5}
                  className={cn(i === sel ? "fill-brand-600" : "fill-surface stroke-brand-600")}
                  strokeWidth={2}
                />
                {/* área de toque maior que o ponto */}
                <rect
                  x={p.x - W / g.points.length / 2}
                  y={0}
                  width={W / g.points.length}
                  height={H}
                  fill="transparent"
                  onPointerEnter={() => setActive(i)}
                  onClick={() => setActive(i)}
                >
                  <title>{`${shortDate(p.date)}: ${formatKg(p.load)}${p.reps ? ` × ${p.reps}` : ""}`}</title>
                </rect>
              </g>
            ))}
          </svg>

          {/* os mesmos números em lista (leitura sem o gráfico) */}
          <ol className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 text-sm">
            {[...g.points].reverse().map((p, i) => (
              <li key={p.date + i} className="flex items-center justify-between px-3 py-2">
                <span className="text-zinc-500">{shortDate(p.date)}</span>
                <span className="font-medium tabular-nums">
                  {formatKg(p.load)}
                  {p.reps ? <span className="text-zinc-500"> × {p.reps}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </Modal>
    </>
  );
}
