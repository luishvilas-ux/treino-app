import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeConsumption, type FuelLog } from "@/lib/fuel";
import type { FuelLogRow, Vehicle } from "@/lib/types";

/** Apoio dos formulários: veículos ativos, contas, cartões e integrantes. */
export async function loadVehicleFormData(supabase: SupabaseClient, familyId: string) {
  const [v, a, c, m] = await Promise.all([
    supabase.from("vehicles").select("id, nickname, fuel_type, current_odometer").eq("family_id", familyId).eq("status", "active").order("nickname"),
    supabase.from("accounts").select("id, name").eq("family_id", familyId).eq("archived", false).order("name"),
    supabase.from("credit_cards").select("id, name").eq("family_id", familyId).eq("archived", false).order("name"),
    supabase.from("family_members").select("id, display_name").eq("family_id", familyId).eq("active", true).order("display_name"),
  ]);
  return {
    vehicles: (v.data ?? []) as Array<Pick<Vehicle, "id" | "nickname" | "fuel_type" | "current_odometer">>,
    accounts: a.data ?? [], cards: c.data ?? [], members: m.data ?? [],
  };
}

export function toFuelLogs(rows: FuelLogRow[]): FuelLog[] {
  return rows.map((r) => ({
    id: r.id, filledAt: r.filled_at, odometer: Number(r.odometer), liters: Number(r.liters),
    totalAmount: Number(r.total_amount), fuelType: r.fuel_type, fullTank: r.full_tank,
  }));
}

export function consumptionOf(rows: FuelLogRow[]) {
  return computeConsumption(toFuelLogs(rows));
}
