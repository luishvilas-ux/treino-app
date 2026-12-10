"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, zodToState, type ActionState } from "@/lib/action-state";
import { requireFamily } from "@/lib/dal";
import { centsToDecimal, toCents } from "@/lib/money";
import { parseBRNumber } from "@/lib/numbers";
import { isValidISODate, todayISO } from "@/lib/dates";
import { MAINTENANCE_TYPE_LABEL } from "@/lib/types";

// ------------------------------ helpers -------------------------------------
const text = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const optUuid = z.string().optional().transform((v) => (v ? v : null));
const date = z.string().refine(isValidISODate, "Data inválida.");
const optDate = z.string().optional().transform((v) => v || null).refine((v) => v === null || isValidISODate(v), "Data inválida.");
const num = (msg: string, min = 0) => z.string().transform(parseBRNumber).refine((n) => Number.isFinite(n) && n >= min, msg);
const optNum = (msg: string) => z.string().optional().transform((v) => (v && v.trim() ? parseBRNumber(v) : null))
  .refine((n) => n === null || (Number.isFinite(n) && n >= 0), msg);
const money = z.string().transform(toCents).refine((c) => Number.isFinite(c) && c > 0, "Informe um valor maior que zero.");
const optMoney = z.string().optional().transform((v) => (v && v.trim() ? toCents(v) : 0)).refine((c) => Number.isFinite(c) && c >= 0, "Valor inválido.");
/** "acc:<id>" | "card:<id>" | "" → colunas account_id / card_id. */
const source = z.string().optional().transform((v) => {
  const [k, id] = (v ?? "").split(":");
  return { account_id: k === "acc" && id ? id : null, card_id: k === "card" && id ? id : null };
});
/** "2026-03-10T14:30" (hora de Brasília) → timestamptz. */
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Data e hora inválidas.")
  .refine((v) => isValidISODate(v.slice(0, 10)), "Data inválida.").transform((v) => `${v}:00-03:00`);

function done(msg: string): ActionState {
  revalidatePath("/", "layout");
  return { success: msg };
}
function vehiclePath(id: string, tab?: string) {
  return `/veiculos/${id}${tab ? `?aba=${tab}` : ""}`;
}

// ------------------------------ veículo -------------------------------------
const vehicleSchema = z.object({
  nickname: z.string().trim().min(1, "Informe um apelido (ex.: Onix da Bia).").max(60),
  vehicle_type: z.enum(["car", "motorcycle", "truck", "van", "other"]),
  brand: text(40), model: text(60), version: text(60),
  manufacture_year: z.string().optional().transform((v) => (v ? Number(v) : null)).refine((n) => n === null || (n >= 1900 && n <= 2100), "Ano inválido."),
  model_year: z.string().optional().transform((v) => (v ? Number(v) : null)).refine((n) => n === null || (n >= 1900 && n <= 2101), "Ano inválido."),
  plate: z.string().trim().max(10).optional().transform((v) => (v ? v.toUpperCase().replace(/[^A-Z0-9]/g, "") : null)),
  renavam: text(20), color: text(30),
  fuel_type: z.enum(["gasoline", "ethanol", "flex", "diesel", "gnv", "electric", "hybrid"]),
  tank_capacity: optNum("Capacidade inválida."),
  acquisition_date: optDate,
  acquisition_value: optMoney,
  acquisition_odometer: z.string().optional().transform((v) => (v && v.trim() ? parseBRNumber(v) : 0)).refine((n) => Number.isFinite(n) && n >= 0, "Quilometragem inválida."),
  market_value: optMoney,
  owner_member_id: optUuid,
  notes: text(1000),
});

export async function saveVehicle(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = vehicleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase, family } = await requireFamily();
  const v = parsed.data;
  const row = {
    ...v, family_id: family.id,
    tank_capacity: v.tank_capacity || null,
    acquisition_value: v.acquisition_value ? centsToDecimal(v.acquisition_value) : null,
    market_value: v.market_value ? centsToDecimal(v.market_value) : null,
  };
  const id = String(formData.get("id") ?? "");
  if (id) {
    const { error } = await supabase.from("vehicles").update(row).eq("id", id).eq("family_id", family.id);
    if (error) return { error: dbErrorMessage(error) };
    return done("Veículo atualizado.");
  }
  const { data, error } = await supabase.from("vehicles").insert(row).select("id").single();
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  redirect(`/veiculos/${data.id}`);
}

export async function setVehicleStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const status = z.enum(["active", "sold", "inactive"]).safeParse(formData.get("status"));
  if (!status.success) return { error: "Situação inválida." };
  const { supabase, family } = await requireFamily();
  const { error } = await supabase.from("vehicles").update({ status: status.data }).eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  return done(status.data === "active" ? "Veículo reativado." : "Veículo arquivado. O histórico e os lançamentos financeiros são mantidos.");
}

// --------------------------- abastecimentos ---------------------------------
const fuelSchema = z.object({
  vehicle_id: z.string().uuid("Escolha o veículo."),
  filled_at: localDateTime,
  odometer: num("Informe o odômetro."),
  fuel_type: z.enum(["gasoline", "ethanol", "diesel", "gnv", "electric", "gasoline_premium", "other"]),
  liters: num("Informe a quantidade de litros.", 0.001).refine((n) => n > 0, "Informe a quantidade de litros."),
  price_per_liter: optNum("Preço inválido."),
  total_amount: optMoney,
  full_tank: z.string().optional(),
  station: text(80),
  source,
  payment_method: z.enum(["", "pix", "debit", "credit", "cash", "other"]).default("").transform((v) => v || null),
  member_id: optUuid,
  notes: text(500),
});

export async function saveFuelLog(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = fuelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const v = parsed.data;
  // Valor total e preço por litro: o total informado prevalece (é o que foi pago).
  let totalCents = v.total_amount;
  let price = v.price_per_liter ?? 0;
  if (totalCents > 0) price = Math.round((totalCents / 100 / v.liters) * 1000) / 1000;
  else if (price > 0) totalCents = Math.round(price * v.liters * 100);
  else return { error: "Informe o valor total ou o preço por litro.", fieldErrors: { total_amount: "Informe o valor total." } };
  if (price <= 0) return { error: "Preço por litro inválido." };

  const { supabase, family, member } = await requireFamily();
  const row = {
    family_id: family.id, vehicle_id: v.vehicle_id, filled_at: v.filled_at, odometer: v.odometer, fuel_type: v.fuel_type,
    liters: v.liters, price_per_liter: price, total_amount: centsToDecimal(totalCents), full_tank: v.full_tank === "on",
    station: v.station, ...v.source, payment_method: v.source.card_id ? "credit" : v.payment_method,
    member_id: v.member_id ?? member.id, notes: v.notes,
  };
  const id = String(formData.get("id") ?? "");
  const { error } = id
    ? await supabase.from("fuel_logs").update(row).eq("id", id).eq("family_id", family.id)
    : await supabase.from("fuel_logs").insert(row);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  redirect(`${vehiclePath(v.vehicle_id, "abastecimentos")}&ok=salvo`);
}

export async function deleteFuelLog(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const { error, count } = await supabase.from("fuel_logs").delete({ count: "exact" }).eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  if (!count) return { error: "Sem permissão para excluir este abastecimento." };
  return done("Abastecimento excluído. O lançamento financeiro e o consumo foram recalculados.");
}

// ---------------------------- manutenções -----------------------------------
const maintenanceSchema = z.object({
  vehicle_id: z.string().uuid("Escolha o veículo."),
  service_date: date,
  odometer: optNum("Odômetro inválido."),
  maintenance_type: z.string().regex(/^[a-z_]{2,30}$/, "Escolha o tipo."),
  kind: z.enum(["preventive", "corrective"]),
  description: text(120), parts: text(500), provider: text(80),
  parts_cost: optMoney, labor_cost: optMoney,
  warranty_until: optDate,
  source,
  payment_method: z.enum(["", "pix", "debit", "credit", "cash", "boleto", "transfer", "other"]).default("").transform((v) => v || null),
  paid: z.string().optional(),
  notes: text(1000),
});

export async function saveMaintenance(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = maintenanceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const v = parsed.data;
  if (v.parts_cost + v.labor_cost <= 0) return { error: "Informe o custo de peças e/ou mão de obra.", fieldErrors: { labor_cost: "Informe o custo." } };
  const { supabase, family } = await requireFamily();
  const row = {
    family_id: family.id, vehicle_id: v.vehicle_id, service_date: v.service_date, odometer: v.odometer,
    maintenance_type: v.maintenance_type, kind: v.kind, description: v.description, parts: v.parts, provider: v.provider,
    parts_cost: centsToDecimal(v.parts_cost), labor_cost: centsToDecimal(v.labor_cost),
    total_cost: centsToDecimal(v.parts_cost + v.labor_cost), warranty_until: v.warranty_until,
    ...v.source, payment_method: v.source.card_id ? "credit" : v.payment_method,
    paid: v.source.card_id ? true : v.paid === "on", notes: v.notes,
  };
  const id = String(formData.get("id") ?? "");
  const { error } = id
    ? await supabase.from("vehicle_maintenances").update(row).eq("id", id).eq("family_id", family.id)
    : await supabase.from("vehicle_maintenances").insert(row);
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  redirect(`${vehiclePath(v.vehicle_id, "manutencoes")}&ok=salvo`);
}

export async function deleteMaintenance(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const { error, count } = await supabase.from("vehicle_maintenances").delete({ count: "exact" }).eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  if (!count) return { error: "Sem permissão para excluir esta manutenção." };
  return done("Manutenção excluída.");
}

// ------------------------- plano preventivo ---------------------------------
const planSchema = z.object({
  vehicle_id: z.string().uuid(),
  maintenance_type: z.string().regex(/^[a-z_]{2,30}$/, "Escolha o tipo."),
  label: text(60),
  interval_km: optNum("Intervalo inválido."),
  interval_months: z.string().optional().transform((v) => (v ? Number(v) : null)).refine((n) => n === null || (Number.isInteger(n) && n > 0), "Meses inválidos."),
  alert_km_before: optNum("Antecedência inválida."),
  alert_days_before: z.string().optional().transform((v) => (v ? Number(v) : 15)).refine((n) => Number.isInteger(n) && n >= 0, "Dias inválidos."),
  last_done_date: optDate,
  last_done_odometer: optNum("Odômetro inválido."),
}).refine((d) => d.interval_km || d.interval_months, { message: "Informe o intervalo em km e/ou em meses.", path: ["interval_km"] });

export async function savePlan(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = planSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const v = parsed.data;
  const { supabase, family } = await requireFamily();
  const label = v.label ?? MAINTENANCE_TYPE_LABEL[v.maintenance_type] ?? v.maintenance_type;
  const row = {
    family_id: family.id, vehicle_id: v.vehicle_id, maintenance_type: v.maintenance_type, label,
    interval_km: v.interval_km || null, interval_months: v.interval_months, alert_km_before: v.alert_km_before ?? 1000,
    alert_days_before: v.alert_days_before, last_done_date: v.last_done_date, last_done_odometer: v.last_done_odometer, active: true,
  };
  const { error } = await supabase.from("maintenance_plans").upsert(row, { onConflict: "vehicle_id,maintenance_type" });
  if (error) return { error: dbErrorMessage(error) };
  return done("Plano preventivo salvo. O próximo vencimento considera o que ocorrer primeiro: data ou quilometragem.");
}

export async function deletePlan(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const { error } = await supabase.from("maintenance_plans").update({ active: false }).eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  return done("Plano desativado.");
}

// ------------------- documentação e despesas do veículo ---------------------
const expenseSchema = z.object({
  vehicle_id: z.string().uuid(),
  expense_type: z.enum(["ipva", "licensing", "insurance", "assistance", "financing", "fine", "toll", "parking", "wash", "accessory", "other"]),
  description: text(120),
  amount: money,
  expense_date: date,
  due_date: optDate,
  valid_until: optDate,
  document_number: text(40),
  source,
  paid: z.string().optional(),
  notes: text(1000),
});

export async function saveVehicleExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = expenseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const v = parsed.data;
  const { supabase, family } = await requireFamily();
  const paid = !v.source.card_id && v.paid === "on";
  if (paid && !v.source.account_id) return { error: "Para marcar como pago, escolha a conta.", fieldErrors: { source: "Escolha a conta." } };
  const row = {
    family_id: family.id, vehicle_id: v.vehicle_id, expense_type: v.expense_type, description: v.description,
    amount: centsToDecimal(v.amount), expense_date: v.expense_date, due_date: v.due_date ?? v.expense_date,
    valid_until: v.valid_until, document_number: v.document_number, ...v.source,
    payment_method: v.source.card_id ? "credit" : null,
    status: v.source.card_id ? "pending" : paid ? "paid" : "pending", paid_date: paid ? todayISO() : null, notes: v.notes,
  };
  const id = String(formData.get("id") ?? "");
  const { error } = id
    ? await supabase.from("vehicle_expenses").update(row).eq("id", id).eq("family_id", family.id)
    : await supabase.from("vehicle_expenses").insert(row);
  if (error) return { error: dbErrorMessage(error) };
  return done("Despesa do veículo salva e lançada no financeiro.");
}

export async function payVehicleExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const account_id = String(formData.get("account_id") ?? "");
  if (!account_id) return { error: "Escolha a conta." };
  const { error } = await supabase.from("vehicle_expenses").update({ status: "paid", paid_date: todayISO(), account_id, card_id: null })
    .eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  return done("Marcado como pago.");
}

export async function deleteVehicleExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const { error, count } = await supabase.from("vehicle_expenses").delete({ count: "exact" }).eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  if (!count) return { error: "Sem permissão para excluir." };
  return done("Despesa excluída.");
}

// ------------------------------ odômetro ------------------------------------
export async function addOdometerReading(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    vehicle_id: z.string().uuid(),
    read_at: localDateTime,
    odometer: num("Informe o odômetro."),
    notes: text(200),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodToState(parsed.error);
  const { supabase, family } = await requireFamily();
  const { error } = await supabase.from("odometer_readings").insert({ ...parsed.data, family_id: family.id });
  if (error) return { error: dbErrorMessage(error) };
  return done("Leitura registrada.");
}

export async function deleteOdometerReading(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const { error, count } = await supabase.from("odometer_readings").delete({ count: "exact" }).eq("id", String(formData.get("id"))).eq("family_id", family.id);
  if (error) return { error: dbErrorMessage(error) };
  if (!count) return { error: "Sem permissão para excluir." };
  return done("Leitura excluída.");
}
