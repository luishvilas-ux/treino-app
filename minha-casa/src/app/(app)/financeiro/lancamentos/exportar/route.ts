import { NextResponse, type NextRequest } from "next/server";
import { requireFamily } from "@/lib/dal";
import { buildTxQuery, type TxFilters } from "../query";

const KIND: Record<string, string> = { income: "Receita", expense: "Despesa", refund: "Estorno" };
const STATUS: Record<string, string> = { pending: "Pendente", paid: "Pago", canceled: "Cancelado" };

function csvCell(v: unknown) {
  let s = v === null || v === undefined ? "" : String(v);
  // Evita injeção de fórmulas ao abrir no Excel/Planilhas.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const br = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

/** Exporta os lançamentos filtrados em CSV (padrão brasileiro: ";" e vírgula decimal). */
export async function GET(request: NextRequest) {
  const f = Object.fromEntries(request.nextUrl.searchParams) as TxFilters;
  const { supabase, family } = await requireFamily();
  const { query, period } = await buildTxQuery(supabase, family.id, f,
    "kind, description, amount, status, competence_date, due_date, paid_date, payment_method, notes, categories(name), accounts(name), family_members(display_name)");
  const { data, error } = await query.limit(10000);
  if (error) return new NextResponse(error.message, { status: 400 });
  type Row = { kind: string; description: string; amount: string; status: string; competence_date: string; due_date: string | null; paid_date: string | null; payment_method: string | null; notes: string | null; categories: { name: string } | null; accounts: { name: string } | null; family_members: { display_name: string } | null };
  const header = ["Tipo", "Descrição", "Valor", "Situação", "Competência", "Vencimento", "Pagamento", "Categoria", "Conta", "Responsável", "Forma", "Observações"];
  const lines = (data as unknown as Row[]).map((r) => [
    KIND[r.kind], r.description, Number(r.amount).toFixed(2).replace(".", ","), STATUS[r.status], br(r.competence_date), br(r.due_date), br(r.paid_date),
    r.categories?.name, r.accounts?.name, r.family_members?.display_name, r.payment_method, r.notes,
  ].map(csvCell).join(";"));
  const body = "﻿" + [header.join(";"), ...lines].join("\r\n");
  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="lancamentos_${period.start}_${period.end}.csv"`,
      "cache-control": "no-store",
    },
  });
}
