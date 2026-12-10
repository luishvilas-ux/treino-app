/**
 * Números no formato brasileiro (km, litros, preço por litro).
 * "45.000" → 45000 · "45.000,5" → 45000.5 · "40,25" → 40.25 · "40.25" → 40.25
 */
export function parseBRNumber(value: string | number | null | undefined): number {
  if (typeof value === "number") return value;
  if (value == null) return NaN;
  let s = String(value).trim().replace(/\s|km|l$/gi, "");
  if (!s) return NaN;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

const nf = (min: number, max: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max });
const KM = nf(0, 1);
const DEC = nf(0, 2);

export function formatKm(v: string | number | null | undefined): string {
  const n = Number(v);
  return Number.isFinite(n) ? `${KM.format(n)} km` : "—";
}
export function formatNumber(v: string | number | null | undefined, maxDecimals = 2): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return maxDecimals === 2 ? DEC.format(n) : nf(0, maxDecimals).format(n);
}
/** Valor para preencher um campo de formulário (vírgula decimal, sem milhar). */
export function numberInput(v: string | number | null | undefined): string {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? "" : String(n).replace(".", ",");
}

/** Preço por litro: "R$ 5,899/L" (2 a 3 casas). */
export function formatPricePerLiter(v: string | number | null | undefined): string {
  const n = Number(v);
  return Number.isFinite(n) ? `R$ ${nf(2, 3).format(n)}/L` : "—";
}
