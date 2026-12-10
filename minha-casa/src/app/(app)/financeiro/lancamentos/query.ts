import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePeriod, todayISO } from "@/lib/dates";

export type TxFilters = { tipo?: string; status?: string; categoria?: string; conta?: string; resp?: string; q?: string; mes?: string; ano?: string; de?: string; ate?: string; regime?: string };

/** Consulta de lançamentos com filtros (usada na lista e na exportação CSV). */
export async function buildTxQuery(supabase: SupabaseClient, familyId: string, f: TxFilters, select = "*") {
  const today = todayISO();
  const period = resolvePeriod(f);
  // "Vencidas" ignora o período: mostra todas em atraso.
  const overdue = f.status === "overdue";
  // Regime de caixa filtra pela data de pagamento; competência, pela data de competência.
  const dateCol = f.regime === "caixa" ? "paid_date" : f.status === "pending" ? "due_date" : "competence_date";
  let q = supabase.from("transactions").select(select).eq("family_id", familyId);
  if (overdue) q = q.eq("status", "pending").lt("due_date", today).is("card_id", null);
  else {
    q = q.gte(dateCol, period.start).lte(dateCol, period.end);
    if (f.status === "pending" || f.status === "paid" || f.status === "canceled") q = q.eq("status", f.status);
    if (f.regime === "caixa") q = q.eq("status", "paid");
  }
  if (f.tipo === "income" || f.tipo === "expense" || f.tipo === "refund") q = q.eq("kind", f.tipo);
  if (f.categoria && /^[0-9a-f-]{36}$/i.test(f.categoria)) {
    // Categoria inclui suas subcategorias.
    const { data: subs } = await supabase.from("categories").select("id").eq("family_id", familyId).eq("parent_id", f.categoria);
    q = q.in("category_id", [f.categoria, ...(subs ?? []).map((c) => c.id as string)]);
  }
  if (f.conta) q = q.eq("account_id", f.conta);
  if (f.resp) q = q.eq("member_id", f.resp);
  if (f.q) q = q.ilike("description", `%${f.q.replace(/[%_,()]/g, " ")}%`);
  return { query: q.order(overdue ? "due_date" : dateCol, { ascending: false }).order("created_at", { ascending: false }), period, today };
}
