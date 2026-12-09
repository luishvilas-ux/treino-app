import { todayBR } from "@/lib/utils";

/** "2026-12" -> "2026-12-01" (primeiro dia do mês, como fica no banco). */
export const monthStart = (ym: string) => `${ym}-01`;
export const currentMonth = () => todayBR().slice(0, 7);

export function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function monthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]} de ${y}`;
}

export function formatMoney(n: number | null | undefined) {
  if (n === null || n === undefined) return "—";
  return Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export type PaymentStatus = "paid" | "late" | "open" | "none";

/** Situação da mensalidade de um mês. */
export function paymentStatus(opts: { hasBilling: boolean; paid: boolean; month: string; dueDay: number }): PaymentStatus {
  if (opts.paid) return "paid";
  if (!opts.hasBilling) return "none";
  const today = todayBR();
  const due = `${opts.month}-${String(opts.dueDay).padStart(2, "0")}`;
  return today > due ? "late" : "open";
}
