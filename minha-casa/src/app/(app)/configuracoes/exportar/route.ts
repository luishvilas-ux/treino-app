import { NextResponse } from "next/server";
import { requireFamily } from "@/lib/dal";

/** Tabelas exportadas (somente o que o RLS permite ao usuário ver). */
const TABLES = [
  "families", "family_members", "family_settings", "categories", "accounts", "credit_cards", "card_invoices",
  "transactions", "transfers", "invoice_payments", "recurrences", "budgets", "goals", "goal_contributions",
  "vehicles", "fuel_logs", "odometer_readings", "vehicle_maintenances", "maintenance_plans", "vehicle_expenses",
  "tasks", "task_items", "events", "products", "shopping_lists", "shopping_items", "price_history",
  "assets", "home_maintenances", "attachments", "notifications",
];

/** Exportação completa dos dados da família (portabilidade – LGPD art. 18). */
export async function GET() {
  const { supabase, family } = await requireFamily();
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), family_id: family.id, format: "minha-casa-export-v1" };
  for (const t of TABLES) {
    const q = t === "families" ? supabase.from(t).select("*").eq("id", family.id) : supabase.from(t).select("*").eq("family_id", family.id);
    const { data, error } = await q.limit(100000);
    out[t] = error ? { error: error.message } : data;
  }
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="minha-casa-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
