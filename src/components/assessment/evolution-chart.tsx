"use client";

import { useState } from "react";
import { cn, formatDate } from "@/lib/utils";

export type Metric = {
  key: string;
  label: string;
  unit: string;
  /** Para colorir a variação: cair é bom (peso, gordura, cintura…) ou subir é bom (braço, massa magra). */
  lowerIsBetter: boolean;
  points: { date: string; value: number }[];
};

const fmt = (n: number, unit: string) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unit}`;

/** Evolução de uma medida por vez (uma série, sem legenda), com toque/hover em cada avaliação. */
export function EvolutionChart({ metrics }: { metrics: Metric[] }) {
  const available = metrics.filter((m) => m.points.length >= 2);
  const [key, setKey] = useState(available[0]?.key);
  const [hover, setHover] = useState<number | null>(null);
  const metric = available.find((m) => m.key === key) ?? available[0];
  if (!metric) return null;

  const pts = metric.points;
  const W = 340;
  const H = 170;
  const pad = { l: 40, r: 14, t: 16, b: 26 };
  const vals = pts.map((p) => p.value);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  const margin = (max - min) * 0.15 || Math.max(1, max * 0.02);
  min -= margin;
  max += margin;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / (pts.length - 1);
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const ticks = [0, 0.5, 1].map((t) => min + t * (max - min));
  const first = pts[0];
  const last = pts[pts.length - 1];
  const delta = Math.round((last.value - first.value) * 10) / 10;
  const good = delta === 0 ? null : metric.lowerIsBetter ? delta < 0 : delta > 0;
  const sel = hover ?? pts.length - 1;
  const selPt = pts[sel];

  return (
    <div className="flex flex-col gap-3">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Medida">
        {available.map((m) => (
          <button
            key={m.key}
            type="button"
            role="tab"
            aria-selected={m.key === metric.key}
            onClick={() => {
              setKey(m.key);
              setHover(null);
            }}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1 text-sm",
              m.key === metric.key
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-zinc-200 bg-surface text-zinc-700 hover:bg-zinc-50",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-sm text-zinc-500">
          {formatDate(selPt.date)}:{" "}
          <strong className="text-lg text-zinc-900 tabular-nums">{fmt(selPt.value, metric.unit)}</strong>
        </p>
        {delta !== 0 && (
          <p className={cn("text-sm font-medium", good ? "text-brand-700" : "text-zinc-600")}>
            {delta > 0 ? "+" : "−"}
            {fmt(Math.abs(delta), metric.unit)} desde {formatDate(first.date)}
          </p>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y select-none"
        role="img"
        aria-label={`Evolução de ${metric.label}: de ${fmt(first.value, metric.unit)} em ${formatDate(first.date)} para ${fmt(last.value, metric.unit)} em ${formatDate(last.date)}`}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="stroke-zinc-200" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 3.5} textAnchor="end" className="fill-zinc-400 text-[10px] tabular-nums">
              {t.toLocaleString("pt-BR", { maximumFractionDigits: max - min < 6 ? 1 : 0 })}
            </text>
          </g>
        ))}
        <text x={x(0)} y={H - 8} textAnchor="start" className="fill-zinc-500 text-[10px]">
          {formatDate(first.date)}
        </text>
        <text x={x(pts.length - 1)} y={H - 8} textAnchor="end" className="fill-zinc-500 text-[10px]">
          {formatDate(last.date)}
        </text>
        {hover !== null && (
          <line x1={x(sel)} x2={x(sel)} y1={pad.t} y2={H - pad.b} className="stroke-zinc-400" strokeWidth={1} strokeDasharray="3 3" />
        )}
        <path d={path} fill="none" stroke="var(--color-brand-600)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => (
          <g key={p.date + i}>
            <circle
              cx={x(i)}
              cy={y(p.value)}
              r={i === sel ? 5.5 : 4}
              fill={i === sel ? "var(--color-brand-600)" : "white"}
              stroke="var(--color-brand-600)"
              strokeWidth={2}
            />
            {/* área de toque maior que o ponto */}
            <rect
              x={x(i) - Math.min(16, (W - pad.l - pad.r) / (pts.length - 1) / 2)}
              y={pad.t}
              width={Math.min(32, (W - pad.l - pad.r) / (pts.length - 1))}
              height={H - pad.t - pad.b}
              fill="transparent"
              tabIndex={0}
              aria-label={`${formatDate(p.date)}: ${fmt(p.value, metric.unit)}`}
              onPointerEnter={() => setHover(i)}
              onPointerDown={() => setHover(i)}
              onFocus={() => setHover(i)}
            />
          </g>
        ))}
      </svg>

      <details className="text-sm">
        <summary className="cursor-pointer text-zinc-500">Ver em tabela</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="text-zinc-500">
              <th className="py-1 font-normal">Data</th>
              <th className="py-1 text-right font-normal">{metric.label}</th>
            </tr>
          </thead>
          <tbody>
            {[...pts].reverse().map((p, i) => (
              <tr key={p.date + i} className="border-t border-zinc-100">
                <td className="py-1">{formatDate(p.date)}</td>
                <td className="py-1 text-right tabular-nums">{fmt(p.value, metric.unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
