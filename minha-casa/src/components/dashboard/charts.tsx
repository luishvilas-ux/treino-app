"use client";

import { useState } from "react";
import { formatBRL } from "@/lib/money";
import { shortMonthLabel } from "@/lib/dates";
import { useUiPrefs } from "@/components/layout/ui-prefs";

const fmt = (v: number, hide: boolean) => (hide ? "R$ •••" : formatBRL(v));
const compact = (v: number) =>
  v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });

/**
 * Receitas x despesas por mês (barras agrupadas, um eixo).
 * Cores: paleta categórica validada (azul = receitas, laranja = despesas),
 * legenda + tooltip ao passar/tocar + tabela alternativa.
 */
export function MonthlyChart({ data }: { data: Array<{ month: string; income: number; expense: number }> }) {
  const { hideValues } = useUiPrefs();
  const [hover, setHover] = useState<number | null>(null);
  const rows = data.map((d) => ({ ...d, income: Number(d.income), expense: Number(d.expense) }));
  const max = Math.max(1, ...rows.flatMap((d) => [d.income, d.expense]));
  const W = 640, H = 220, top = 12, bottom = 26, left = 44;
  const plotH = H - top - bottom;
  const band = (W - left) / rows.length;
  const barW = Math.min(14, band / 3);
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];

  return (
    <figure className="relative">
      <div className="mb-2 flex gap-4 text-xs text-zinc-600">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-chart-1" />Receitas</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-chart-2" />Despesas</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Receitas e despesas por mês nos últimos 12 meses">
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={left} x2={W} y1={y(t)} y2={y(t)} className="stroke-zinc-200" strokeWidth={1} />
            {!hideValues && <text x={left - 6} y={y(t) + 4} textAnchor="end" className="fill-zinc-500 text-[10px]">{compact(t)}</text>}
          </g>
        ))}
        {rows.map((d, i) => {
          const cx = left + band * i + band / 2;
          const bar = (v: number, x: number, cls: string) => {
            const h = Math.max(0, top + plotH - y(v));
            return h > 0 ? <rect x={x} y={y(v)} width={barW} height={h} rx={Math.min(4, h)} className={cls} /> : null;
          };
          return (
            <g key={d.month} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)}>
              {hover === i && <rect x={cx - band / 2} y={top} width={band} height={plotH} className="fill-zinc-100" />}
              {bar(d.income, cx - barW - 1, "fill-chart-1")}
              {bar(d.expense, cx + 1, "fill-chart-2")}
              <text x={cx} y={H - 8} textAnchor="middle" className="fill-zinc-500 text-[10px]">{shortMonthLabel(d.month)}</text>
              <rect x={cx - band / 2} y={0} width={band} height={H} fill="transparent" />
            </g>
          );
        })}
      </svg>
      {hover !== null && rows[hover] && (
        <div className="pointer-events-none absolute top-6 right-0 rounded-lg border border-zinc-200 bg-surface px-3 py-2 text-xs shadow-md">
          <p className="mb-1 font-semibold">{shortMonthLabel(rows[hover].month)}</p>
          <p className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-chart-1" />Receitas: <b className="tabular-nums">{fmt(rows[hover].income, hideValues)}</b></p>
          <p className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-chart-2" />Despesas: <b className="tabular-nums">{fmt(rows[hover].expense, hideValues)}</b></p>
        </div>
      )}
      <details className="mt-2 text-xs text-zinc-600">
        <summary className="cursor-pointer">Ver em tabela</summary>
        <table className="mt-2 w-full">
          <thead><tr className="text-left text-zinc-500"><th>Mês</th><th className="text-right">Receitas</th><th className="text-right">Despesas</th><th className="text-right">Saldo</th></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.month} className="border-t border-zinc-100">
                <td>{shortMonthLabel(d.month)}</td>
                <td className="text-right tabular-nums">{fmt(d.income, hideValues)}</td>
                <td className="text-right tabular-nums">{fmt(d.expense, hideValues)}</td>
                <td className="text-right tabular-nums">{fmt(d.income - d.expense, hideValues)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Despesas por categoria: barras horizontais de um só tom (magnitude), com rótulo e valor. */
export function CategoryBars({ data, total }: { data: Array<{ category: string; amount: number }>; total: number }) {
  const { hideValues } = useUiPrefs();
  const rows = data.map((d) => ({ ...d, amount: Number(d.amount) }));
  const top = rows.slice(0, 7);
  const rest = rows.slice(7).reduce((s, d) => s + d.amount, 0);
  if (rest > 0) top.push({ category: "Outras", amount: rest });
  const max = Math.max(1, ...top.map((d) => d.amount));
  return (
    <ul className="flex flex-col gap-3" aria-label="Despesas por categoria">
      {top.map((d) => (
        <li key={d.category} title={`${d.category}: ${fmt(d.amount, hideValues)}`}>
          <div className="mb-1 flex justify-between gap-2 text-sm">
            <span className="truncate text-zinc-700">{d.category}</span>
            <span className="shrink-0 tabular-nums text-zinc-900">
              {fmt(d.amount, hideValues)}
              <span className="ml-1.5 text-xs text-zinc-500">{total > 0 ? Math.round((d.amount / total) * 100) : 0}%</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-chart-track">
            <div className="h-2 rounded-full bg-chart-1" style={{ width: `${Math.max(2, (d.amount / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Barra de progresso (orçamento/metas) com estado textual além da cor. */
export function ProgressBar({ value, max, warnAt = 80 }: { value: number; max: number; warnAt?: number }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  const tone = pct >= 100 ? "bg-red-600" : pct >= warnAt ? "bg-amber-500" : "bg-brand-600";
  return (
    <div className="h-2 rounded-full bg-chart-track" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-2 rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(pct > 0 ? 2 : 0, pct))}%` }} />
    </div>
  );
}
