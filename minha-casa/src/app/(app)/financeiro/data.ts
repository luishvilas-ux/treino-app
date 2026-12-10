import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Category } from "@/lib/types";

/** Dados de apoio dos formulários financeiros (categorias, contas, integrantes, histórico). */
export async function loadFinanceFormData(supabase: SupabaseClient, familyId: string) {
  const [cats, accs, cards, mems, recent] = await Promise.all([
    supabase.from("categories").select("*").eq("family_id", familyId).order("name"),
    supabase.from("accounts").select("id, name").eq("family_id", familyId).eq("archived", false).order("name"),
    supabase.from("credit_cards").select("id, name").eq("family_id", familyId).eq("archived", false).order("name"),
    supabase.from("family_members").select("id, display_name").eq("family_id", familyId).eq("active", true).order("display_name"),
    supabase.from("transactions").select("description, category_id, amount, competence_date, kind, account_id")
      .eq("family_id", familyId).order("created_at", { ascending: false }).limit(300),
  ]);
  return {
    categories: (cats.data ?? []) as Category[],
    accounts: accs.data ?? [],
    cards: cards.data ?? [],
    members: mems.data ?? [],
    recent: recent.data ?? [],
  };
}
