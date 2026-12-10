/**
 * Dinheiro em centavos inteiros (number seguro até R$ 90 trilhões).
 * Nunca some valores em reais com ponto flutuante: converta para centavos.
 * No banco os valores ficam em numeric(14,2) e chegam como string ou number.
 */

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Converte "1234.56", 1234.56, "1.234,56" ou "R$ 1.234,56" para centavos. */
export function toCents(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return 0;
    return Math.round(value * 100);
  }
  let s = value.trim().replace(/[R$\s]/g, "");
  const negative = s.startsWith("-");
  s = s.replace(/^-/, "");
  if (s.includes(",")) {
    // Formato brasileiro: ponto = milhar, vírgula = decimal.
    s = s.replace(/\./g, "").replace(",", ".");
  } else if ((s.match(/\./g) ?? []).length > 1) {
    s = s.replace(/\./g, "");
  }
  if (!/^\d*(\.\d*)?$/.test(s) || s === "" || s === ".") return NaN;
  const [int, dec = ""] = s.split(".");
  const cents = Number(int || "0") * 100 + Number((dec + "00").slice(0, 2)) + (Number(dec[2] ?? 0) >= 5 ? 1 : 0);
  return negative ? -cents : cents;
}

/** Centavos -> string decimal para o banco ("1234.56"). */
export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Formata em Real: R$ 1.234,56 */
export function formatBRL(value: string | number | null | undefined, opts?: { cents?: boolean }): string {
  const cents = opts?.cents ? Number(value ?? 0) : toCents(value);
  return BRL.format(cents / 100).replace(/ /g, " ");
}

/** Soma valores monetários sem erro de arredondamento. */
export function sumMoney(values: Array<string | number | null | undefined>): number {
  return values.reduce<number>((acc, v) => acc + toCents(v), 0);
}

/** Divide um total (centavos) em n parcelas; a diferença vai para a 1ª. */
export function splitInstallments(totalCents: number, n: number): number[] {
  if (!Number.isInteger(n) || n < 1) throw new Error("Quantidade de parcelas inválida");
  const base = Math.floor(totalCents / n);
  const rest = totalCents - base * n;
  return Array.from({ length: n }, (_, i) => base + (i === 0 ? rest : 0));
}

/** Variação percentual entre dois valores (null quando não há base). */
export function percentChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/** Valor para preencher um campo de formulário: 1234.5 -> "1234,50" */
export function moneyInput(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  return (toCents(value) / 100).toFixed(2).replace(".", ",");
}
