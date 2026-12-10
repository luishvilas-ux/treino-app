/**
 * Datas no padrão brasileiro (DD/MM/AAAA) e fuso America/Sao_Paulo.
 * Datas civis (vencimento, competência) trafegam como "AAAA-MM-DD" (sem fuso).
 */
export const TIMEZONE = "America/Sao_Paulo";

const ymdFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** Data de hoje (AAAA-MM-DD) em São Paulo. */
export function todayISO(now: Date = new Date()): string {
  return ymdFmt.format(now);
}

/** "2026-03-05" -> "05/03/2026" */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** "05/03/2026" -> "2026-03-05" (null se inválida) */
export function parseBRDate(br: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return isValidISODate(iso) ? iso : null;
}

export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Data e hora em São Paulo: "05/03/2026 14:30" */
export function formatDateTime(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(d);
}

/** Último dia do mês (1-12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Intervalo [início, fim] de um mês: ("2026-02-01", "2026-02-28"). */
export function monthRange(year: number, month: number): { start: string; end: string } {
  const mm = String(month).padStart(2, "0");
  return { start: `${year}-${mm}-01`, end: `${year}-${mm}-${String(daysInMonth(year, month)).padStart(2, "0")}` };
}

/** Soma meses a uma data ISO, limitando o dia ao fim do mês (31/01 + 1 = 28/02). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const nd = Math.min(d, daysInMonth(ny, nm));
  return `${ny}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Diferença em dias (b - a). */
export function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function monthName(month: number): string {
  return MONTHS[month - 1];
}
/** "2026-03" -> "mar/26" */
export function shortMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1].slice(0, 3)}/${String(y).slice(2)}`;
}

export type Period = { start: string; end: string; label: string; kind: "month" | "year" | "custom" };

/**
 * Período a partir dos parâmetros da URL: ?mes=2026-03 | ?ano=2026 | ?de=..&ate=..
 * Padrão: mês atual.
 */
export function resolvePeriod(params: { mes?: string; ano?: string; de?: string; ate?: string }, today = todayISO()): Period {
  if (params.de && params.ate && isValidISODate(params.de) && isValidISODate(params.ate) && params.de <= params.ate) {
    return { start: params.de, end: params.ate, label: `${formatDate(params.de)} a ${formatDate(params.ate)}`, kind: "custom" };
  }
  if (params.ano && /^\d{4}$/.test(params.ano)) {
    const y = Number(params.ano);
    return { start: `${y}-01-01`, end: `${y}-12-31`, label: `Ano de ${y}`, kind: "year" };
  }
  let y = Number(today.slice(0, 4));
  let m = Number(today.slice(5, 7));
  if (params.mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.mes)) {
    y = Number(params.mes.slice(0, 4));
    m = Number(params.mes.slice(5, 7));
  }
  const r = monthRange(y, m);
  const name = monthName(m);
  return { ...r, label: `${name[0].toUpperCase()}${name.slice(1)} de ${y}`, kind: "month" };
}
