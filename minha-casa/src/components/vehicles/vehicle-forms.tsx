"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Gauge, Pencil, Plus, ShieldCheck, Wrench } from "lucide-react";
import {
  addOdometerReading, saveFuelLog, saveMaintenance, savePlan, saveVehicle, saveVehicleExpense,
} from "@/app/(app)/veiculos/actions";
import { useFormAction } from "@/lib/use-form-action";
import { fieldValue } from "@/lib/action-state";
import { Modal } from "@/components/ui/modal";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { formatBRL, moneyInput, toCents } from "@/lib/money";
import { formatNumber, formatPricePerLiter, numberInput, parseBRNumber } from "@/lib/numbers";
import { todayISO } from "@/lib/dates";
import {
  FUEL_LABEL, MAINTENANCE_TYPE_LABEL, VEHICLE_EXPENSE_LABEL, VEHICLE_FUEL_LABEL, VEHICLE_TYPE_LABEL,
  type FuelLogRow, type MaintenanceRow, type PlanStatus, type Vehicle,
} from "@/lib/types";

type Opt = { id: string; name: string };
type Member = { id: string; display_name: string };

/** Hora atual em Brasília no formato do <input type="datetime-local">. */
function nowLocal() {
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date());
  return parts.replace(" ", "T");
}
function toLocalInput(iso: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(" ", "T");
}

/** Conta ou cartão de pagamento: "acc:<id>" / "card:<id>". */
export function PaymentSource({ id, accounts, cards, value, onChange, error, label = "Pago com" }: {
  id: string; accounts: Opt[]; cards: Opt[]; value?: string; onChange?: (v: string) => void; error?: string; label?: string;
}) {
  return (
    <Field label={label} htmlFor={id} error={error}>
      <Select id={id} name="source" {...(onChange ? { value, onChange: (e) => onChange(e.target.value) } : { defaultValue: value })}>
        <option value="">—</option>
        {accounts.length > 0 && <optgroup label="Contas">{accounts.map((a) => <option key={a.id} value={`acc:${a.id}`}>{a.name}</option>)}</optgroup>}
        {cards.length > 0 && <optgroup label="Cartões de crédito">{cards.map((c) => <option key={c.id} value={`card:${c.id}`}>{c.name}</option>)}</optgroup>}
      </Select>
    </Field>
  );
}
/** Após um erro, o React limpa o formulário; recriá-lo aplica os valores devolvidos em state.values. */
const attempts = new WeakMap<object, number>();
let attemptSeq = 0;
function formKey(state: { values?: Record<string, string> }) {
  if (!state.values) return "novo";
  if (!attempts.has(state)) attempts.set(state, ++attemptSeq);
  return `tentativa-${attempts.get(state)}`;
}
const sourceOf = (r?: { account_id: string | null; card_id: string | null } | null) =>
  r?.card_id ? `card:${r.card_id}` : r?.account_id ? `acc:${r.account_id}` : "";

// ------------------------------- veículo ------------------------------------
export function VehicleDialog({ vehicle, members }: { vehicle?: Vehicle; members: Member[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(saveVehicle, () => setOpen(false));
  const e = state.fieldErrors ?? {};
  const v = vehicle;
  return (
    <>
      {v ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Pencil />Editar</Button>
        : <Button size="sm" onClick={() => setOpen(true)}><Plus />Novo veículo</Button>}
      <Modal open={open} onClose={() => setOpen(false)} title={v ? "Editar veículo" : "Novo veículo"}>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={v?.id ?? ""} />
          <FormMessage state={state.error ? state : undefined} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Apelido" htmlFor="v_nick" error={e.nickname} className="col-span-2"><Input id="v_nick" name="nickname" defaultValue={fieldValue(state, "nickname", v?.nickname)} placeholder="Ex.: Onix da Bia" required /></Field>
            <Field label="Tipo" htmlFor="v_type"><Select id="v_type" name="vehicle_type" defaultValue={fieldValue(state, "vehicle_type", v?.vehicle_type ?? "car")}>{Object.entries(VEHICLE_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="Combustível" htmlFor="v_fuel"><Select id="v_fuel" name="fuel_type" defaultValue={fieldValue(state, "fuel_type", v?.fuel_type ?? "flex")}>{Object.entries(VEHICLE_FUEL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="Marca" htmlFor="v_brand"><Input id="v_brand" name="brand" defaultValue={fieldValue(state, "brand", v?.brand)} /></Field>
            <Field label="Modelo" htmlFor="v_model"><Input id="v_model" name="model" defaultValue={fieldValue(state, "model", v?.model)} /></Field>
            <Field label="Versão" htmlFor="v_version"><Input id="v_version" name="version" defaultValue={fieldValue(state, "version", v?.version)} /></Field>
            <Field label="Cor" htmlFor="v_color"><Input id="v_color" name="color" defaultValue={fieldValue(state, "color", v?.color)} /></Field>
            <Field label="Ano de fabricação" htmlFor="v_fy" error={e.manufacture_year}><Input id="v_fy" name="manufacture_year" type="number" min={1900} max={2100} defaultValue={fieldValue(state, "manufacture_year", v?.manufacture_year ?? "")} /></Field>
            <Field label="Ano do modelo" htmlFor="v_my" error={e.model_year}><Input id="v_my" name="model_year" type="number" min={1900} max={2101} defaultValue={fieldValue(state, "model_year", v?.model_year ?? "")} /></Field>
            <Field label="Placa" htmlFor="v_plate"><Input id="v_plate" name="plate" defaultValue={fieldValue(state, "plate", v?.plate)} placeholder="ABC1D23" /></Field>
            <Field label="Renavam" htmlFor="v_ren"><Input id="v_ren" name="renavam" inputMode="numeric" defaultValue={fieldValue(state, "renavam", v?.renavam)} /></Field>
            <Field label="Tanque (litros)" htmlFor="v_tank" error={e.tank_capacity}><Input id="v_tank" name="tank_capacity" inputMode="decimal" defaultValue={fieldValue(state, "tank_capacity", numberInput(v?.tank_capacity))} /></Field>
            <Field label="Responsável" htmlFor="v_owner"><Select id="v_owner" name="owner_member_id" defaultValue={fieldValue(state, "owner_member_id", v?.owner_member_id ?? "")}><option value="">—</option>{members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}</Select></Field>
            <Field label="Data de aquisição" htmlFor="v_acqd" error={e.acquisition_date}><Input id="v_acqd" name="acquisition_date" type="date" defaultValue={fieldValue(state, "acquisition_date", v?.acquisition_date ?? "")} /></Field>
            <Field label="Km na aquisição" htmlFor="v_acqkm" error={e.acquisition_odometer} hint="Registros com km menor são recusados."><Input id="v_acqkm" name="acquisition_odometer" inputMode="decimal" defaultValue={fieldValue(state, "acquisition_odometer", numberInput(v?.acquisition_odometer))} placeholder="0" /></Field>
            <Field label="Valor de aquisição (R$)" htmlFor="v_acqv" error={e.acquisition_value}><Input id="v_acqv" name="acquisition_value" inputMode="decimal" defaultValue={fieldValue(state, "acquisition_value", v?.acquisition_value ? moneyInput(v.acquisition_value) : "")} /></Field>
            <Field label="Valor de mercado atual (R$)" htmlFor="v_mkt" error={e.market_value} hint="Para estimar a depreciação."><Input id="v_mkt" name="market_value" inputMode="decimal" defaultValue={fieldValue(state, "market_value", v?.market_value ? moneyInput(v.market_value) : "")} /></Field>
          </div>
          <Field label="Observações" htmlFor="v_notes"><Textarea id="v_notes" name="notes" defaultValue={fieldValue(state, "notes", v?.notes ?? "")} maxLength={1000} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Salvando...">Salvar</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

// ---------------------------- abastecimento ---------------------------------
export function FuelForm({ vehicles, accounts, cards, members, log, defaultVehicleId, back }: {
  vehicles: Array<Pick<Vehicle, "id" | "nickname" | "fuel_type" | "current_odometer">>;
  accounts: Opt[]; cards: Opt[]; members: Member[]; log?: FuelLogRow; defaultVehicleId?: string; back: string;
}) {
  const [state, action] = useFormAction(saveFuelLog);
  const e = state.fieldErrors ?? {};
  const [vehicleId, setVehicleId] = useState(fieldValue(state, "vehicle_id", log?.vehicle_id ?? defaultVehicleId ?? vehicles[0]?.id));
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const defaultFuel = vehicle?.fuel_type === "diesel" ? "diesel" : vehicle?.fuel_type === "ethanol" ? "ethanol" : vehicle?.fuel_type === "gnv" ? "gnv" : vehicle?.fuel_type === "electric" ? "electric" : "gasoline";
  const [liters, setLiters] = useState(fieldValue(state, "liters", numberInput(log?.liters)));
  const [price, setPrice] = useState(fieldValue(state, "price_per_liter", numberInput(log?.price_per_liter)));
  const [total, setTotal] = useState(fieldValue(state, "total_amount", log ? moneyInput(log.total_amount) : ""));
  const [lastEdited, setLastEdited] = useState<"price" | "total">(log ? "total" : "price");

  // Preenche o terceiro valor a partir dos outros dois.
  const computed = useMemo(() => {
    const l = parseBRNumber(liters);
    if (!(l > 0)) return null;
    if (lastEdited === "price") {
      const p = parseBRNumber(price);
      return p > 0 ? { total: formatBRL(Math.round(p * l * 100) / 100) } : null;
    }
    const t = toCents(total);
    return t > 0 ? { price: formatPricePerLiter(t / 100 / l) } : null;
  }, [liters, price, total, lastEdited]);

  return (
    <form key={formKey(state)} action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={log?.id ?? ""} />
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Veículo" htmlFor="f_vehicle" error={e.vehicle_id}>
          <Select id="f_vehicle" name="vehicle_id" value={vehicleId ?? ""} onChange={(ev) => setVehicleId(ev.target.value)}>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.nickname}</option>)}
          </Select>
        </Field>
        <Field label="Data e hora" htmlFor="f_at" error={e.filled_at}>
          <Input id="f_at" name="filled_at" type="datetime-local" defaultValue={fieldValue(state, "filled_at", log ? toLocalInput(log.filled_at) : nowLocal())} required />
        </Field>
        <Field label="Odômetro (km)" htmlFor="f_odo" error={e.odometer} hint={vehicle ? `Último registro: ${formatNumber(vehicle.current_odometer, 1)} km` : undefined}>
          <Input id="f_odo" name="odometer" inputMode="decimal" defaultValue={fieldValue(state, "odometer", numberInput(log?.odometer))} required />
        </Field>
        <Field label="Combustível" htmlFor="f_fuel">
          <Select key={vehicleId} id="f_fuel" name="fuel_type" defaultValue={fieldValue(state, "fuel_type", log?.fuel_type ?? defaultFuel)}>
            {Object.entries(FUEL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Litros" htmlFor="f_liters" error={e.liters}>
          <Input id="f_liters" name="liters" inputMode="decimal" value={liters} onChange={(ev) => setLiters(ev.target.value)} placeholder="0,000" required />
        </Field>
        <Field label="Preço por litro (R$)" htmlFor="f_price" error={e.price_per_liter} hint={lastEdited === "total" && computed?.price ? `Calculado: ${computed.price}` : undefined}>
          <Input id="f_price" name="price_per_liter" inputMode="decimal" value={price} onChange={(ev) => { setPrice(ev.target.value); setLastEdited("price"); if (ev.target.value) setTotal(""); }} placeholder="0,000" />
        </Field>
        <Field label="Valor total pago (R$)" htmlFor="f_total" error={e.total_amount} hint={lastEdited === "price" && computed?.total ? `Calculado: ${computed.total}` : "Informe o total ou o preço por litro."}>
          <Input id="f_total" name="total_amount" inputMode="decimal" value={total} onChange={(ev) => { setTotal(ev.target.value); setLastEdited("total"); if (ev.target.value) setPrice(""); }} placeholder="0,00" />
        </Field>
        <Field label="Posto" htmlFor="f_station"><Input id="f_station" name="station" defaultValue={fieldValue(state, "station", log?.station)} maxLength={80} /></Field>
        <PaymentSource id="f_source" accounts={accounts} cards={cards} value={fieldValue(state, "source", sourceOf(log))} />
        <Field label="Forma de pagamento" htmlFor="f_pm" hint="No cartão de crédito é ignorada.">
          <Select id="f_pm" name="payment_method" defaultValue={fieldValue(state, "payment_method", log?.payment_method ?? "")}>
            <option value="">—</option><option value="pix">Pix</option><option value="debit">Débito</option><option value="cash">Dinheiro</option><option value="other">Outro</option>
          </Select>
        </Field>
        <Field label="Quem abasteceu" htmlFor="f_member">
          <Select id="f_member" name="member_id" defaultValue={fieldValue(state, "member_id", log?.member_id ?? "")}><option value="">Eu</option>{members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}</Select>
        </Field>
      </div>
      <label className="flex items-start gap-2 rounded-xl border border-zinc-200 p-3 text-sm">
        <input type="checkbox" name="full_tank" defaultChecked={log?.full_tank ?? true} className="mt-0.5 size-4 accent-brand-600" />
        <span><b>Completei o tanque</b><br /><span className="text-zinc-500">O consumo é calculado de tanque cheio a tanque cheio. Abastecimentos parciais entram na soma de litros do próximo tanque cheio.</span></span>
      </label>
      <Field label="Observações" htmlFor="f_notes"><Textarea id="f_notes" name="notes" defaultValue={fieldValue(state, "notes", log?.notes ?? "")} maxLength={500} /></Field>
      <p className="text-xs text-zinc-500">O valor vira uma despesa paga em Veículos › Combustível, sem precisar lançar de novo.</p>
      <div className="flex justify-end gap-2">
        <Link href={back} className={buttonVariants({ variant: "outline" })}>Cancelar</Link>
        <SubmitButton pendingText="Salvando...">Salvar abastecimento</SubmitButton>
      </div>
    </form>
  );
}

// ------------------------------ manutenção ----------------------------------
export function MaintenanceForm({ vehicles, accounts, cards, item, defaultVehicleId, defaultType, back }: {
  vehicles: Array<Pick<Vehicle, "id" | "nickname" | "current_odometer">>; accounts: Opt[]; cards: Opt[];
  item?: MaintenanceRow; defaultVehicleId?: string; defaultType?: string; back: string;
}) {
  const [state, action] = useFormAction(saveMaintenance);
  const e = state.fieldErrors ?? {};
  const [vehicleId, setVehicleId] = useState(fieldValue(state, "vehicle_id", item?.vehicle_id ?? defaultVehicleId ?? vehicles[0]?.id));
  const [src, setSrc] = useState(fieldValue(state, "source", sourceOf(item)));
  const [parts, setParts] = useState(fieldValue(state, "parts_cost", item ? moneyInput(item.parts_cost) : ""));
  const [labor, setLabor] = useState(fieldValue(state, "labor_cost", item ? moneyInput(item.labor_cost) : ""));
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const total = (toCents(parts) || 0) + (toCents(labor) || 0);
  return (
    <form key={formKey(state)} action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={item?.id ?? ""} />
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Veículo" htmlFor="m_vehicle" error={e.vehicle_id}>
          <Select id="m_vehicle" name="vehicle_id" value={vehicleId ?? ""} onChange={(ev) => setVehicleId(ev.target.value)}>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.nickname}</option>)}
          </Select>
        </Field>
        <Field label="Data do serviço" htmlFor="m_date" error={e.service_date}><Input id="m_date" name="service_date" type="date" defaultValue={fieldValue(state, "service_date", item?.service_date ?? todayISO())} required /></Field>
        <Field label="Tipo de serviço" htmlFor="m_type" error={e.maintenance_type}>
          <Select id="m_type" name="maintenance_type" defaultValue={fieldValue(state, "maintenance_type", item?.maintenance_type ?? defaultType ?? "revision")}>
            {Object.entries(MAINTENANCE_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Natureza" htmlFor="m_kind"><Select id="m_kind" name="kind" defaultValue={fieldValue(state, "kind", item?.kind ?? "preventive")}><option value="preventive">Preventiva</option><option value="corrective">Corretiva</option></Select></Field>
        <Field label="Odômetro (km)" htmlFor="m_odo" error={e.odometer} hint={vehicle ? `Atual: ${formatNumber(vehicle.current_odometer, 1)} km` : undefined}><Input id="m_odo" name="odometer" inputMode="decimal" defaultValue={fieldValue(state, "odometer", numberInput(item?.odometer))} /></Field>
        <Field label="Oficina / prestador" htmlFor="m_provider"><Input id="m_provider" name="provider" defaultValue={fieldValue(state, "provider", item?.provider)} /></Field>
        <Field label="Descrição" htmlFor="m_desc" className="sm:col-span-2"><Input id="m_desc" name="description" defaultValue={fieldValue(state, "description", item?.description)} maxLength={120} placeholder="Ex.: Revisão dos 40.000 km" /></Field>
        <Field label="Peças utilizadas" htmlFor="m_parts" className="sm:col-span-2"><Input id="m_parts" name="parts" defaultValue={fieldValue(state, "parts", item?.parts)} maxLength={500} /></Field>
        <Field label="Custo das peças (R$)" htmlFor="m_pc" error={e.parts_cost}><Input id="m_pc" name="parts_cost" inputMode="decimal" value={parts} onChange={(ev) => setParts(ev.target.value)} placeholder="0,00" /></Field>
        <Field label="Mão de obra (R$)" htmlFor="m_lc" error={e.labor_cost} hint={total > 0 ? `Total: ${formatBRL(total / 100)}` : undefined}><Input id="m_lc" name="labor_cost" inputMode="decimal" value={labor} onChange={(ev) => setLabor(ev.target.value)} placeholder="0,00" /></Field>
        <Field label="Garantia até" htmlFor="m_war" error={e.warranty_until}><Input id="m_war" name="warranty_until" type="date" defaultValue={fieldValue(state, "warranty_until", item?.warranty_until ?? "")} /></Field>
        <PaymentSource id="m_source" accounts={accounts} cards={cards} value={src} onChange={setSrc} />
      </div>
      {!src.startsWith("card:") && (
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="paid" defaultChecked={item?.paid ?? true} className="size-4 accent-brand-600" />Já foi pago
        </label>
      )}
      <Field label="Observações" htmlFor="m_notes"><Textarea id="m_notes" name="notes" defaultValue={fieldValue(state, "notes", item?.notes ?? "")} maxLength={1000} /></Field>
      <p className="text-xs text-zinc-500">Gera a despesa em Veículos › Manutenção e atualiza o plano preventivo do mesmo tipo.</p>
      <div className="flex justify-end gap-2">
        <Link href={back} className={buttonVariants({ variant: "outline" })}>Cancelar</Link>
        <SubmitButton pendingText="Salvando...">Salvar manutenção</SubmitButton>
      </div>
    </form>
  );
}

// -------------------------- plano preventivo --------------------------------
export function PlanDialog({ vehicleId, plan }: { vehicleId: string; plan?: PlanStatus }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(savePlan, () => setOpen(false));
  const e = state.fieldErrors ?? {};
  return (
    <>
      {plan ? <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={`Editar plano ${plan.label}`}><Pencil /></Button>
        : <Button size="sm" variant="outline" onClick={() => setOpen(true)}><ShieldCheck />Novo plano</Button>}
      {state.success && !open && <div className="basis-full"><FormMessage state={state} /></div>}
      <Modal open={open} onClose={() => setOpen(false)} title={plan ? "Editar plano preventivo" : "Plano de manutenção preventiva"}
        description="Vence pelo que ocorrer primeiro: quilometragem ou tempo. Registrar a manutenção do mesmo tipo atualiza o plano sozinho.">
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="vehicle_id" value={vehicleId} />
          <FormMessage state={state.error ? state : undefined} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Serviço" htmlFor="p_type" error={e.maintenance_type} className="col-span-2">
              <Select id="p_type" name="maintenance_type" defaultValue={fieldValue(state, "maintenance_type", plan?.maintenance_type ?? "oil_change")} disabled={Boolean(plan)}>
                {Object.entries(MAINTENANCE_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
              {plan && <input type="hidden" name="maintenance_type" value={plan.maintenance_type} />}
            </Field>
            <Field label="A cada (km)" htmlFor="p_km" error={e.interval_km}><Input id="p_km" name="interval_km" inputMode="decimal" defaultValue={fieldValue(state, "interval_km", numberInput(plan?.interval_km))} placeholder="10.000" /></Field>
            <Field label="Ou a cada (meses)" htmlFor="p_m" error={e.interval_months}><Input id="p_m" name="interval_months" type="number" min={1} defaultValue={fieldValue(state, "interval_months", plan?.interval_months ?? "")} placeholder="12" /></Field>
            <Field label="Avisar antes (km)" htmlFor="p_akm"><Input id="p_akm" name="alert_km_before" inputMode="decimal" defaultValue={fieldValue(state, "alert_km_before", numberInput(plan?.alert_km_before ?? 1000))} /></Field>
            <Field label="Avisar antes (dias)" htmlFor="p_ad"><Input id="p_ad" name="alert_days_before" type="number" min={0} defaultValue={fieldValue(state, "alert_days_before", plan?.alert_days_before ?? 15)} /></Field>
            <Field label="Última vez (data)" htmlFor="p_ld" error={e.last_done_date}><Input id="p_ld" name="last_done_date" type="date" defaultValue={fieldValue(state, "last_done_date", plan?.last_done_date ?? "")} /></Field>
            <Field label="Última vez (km)" htmlFor="p_lkm" error={e.last_done_odometer}><Input id="p_lkm" name="last_done_odometer" inputMode="decimal" defaultValue={fieldValue(state, "last_done_odometer", numberInput(plan?.last_done_odometer))} /></Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Salvando...">Salvar plano</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

// ------------------- documentação e despesas do veículo ---------------------
export function VehicleExpenseDialog({ vehicleId, accounts, cards }: { vehicleId: string; accounts: Opt[]; cards: Opt[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(saveVehicleExpense, () => setOpen(false));
  const [src, setSrc] = useState("");
  const e = state.fieldErrors ?? {};
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><Plus />Nova despesa/documento</Button>
      {state.success && !open && <div className="basis-full"><FormMessage state={state} /></div>}
      <Modal open={open} onClose={() => setOpen(false)} title="Documentação ou despesa do veículo" description="IPVA, licenciamento, seguro, multas, pedágio... Vira um lançamento em Veículos no financeiro.">
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="vehicle_id" value={vehicleId} />
          <FormMessage state={state.error ? state : undefined} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo" htmlFor="e_type"><Select id="e_type" name="expense_type" defaultValue={fieldValue(state, "expense_type", "ipva")}>{Object.entries(VEHICLE_EXPENSE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="Valor (R$)" htmlFor="e_amount" error={e.amount}><Input id="e_amount" name="amount" inputMode="decimal" defaultValue={fieldValue(state, "amount")} placeholder="0,00" required /></Field>
            <Field label="Descrição" htmlFor="e_desc" className="col-span-2"><Input id="e_desc" name="description" defaultValue={fieldValue(state, "description")} placeholder="Ex.: IPVA 2027 – cota única" /></Field>
            <Field label="Data (competência)" htmlFor="e_date" error={e.expense_date}><Input id="e_date" name="expense_date" type="date" defaultValue={fieldValue(state, "expense_date", todayISO())} /></Field>
            <Field label="Vencimento" htmlFor="e_due" error={e.due_date}><Input id="e_due" name="due_date" type="date" defaultValue={fieldValue(state, "due_date", "")} /></Field>
            <Field label="Válido até" htmlFor="e_valid" hint="Seguro, licenciamento... gera alerta de renovação."><Input id="e_valid" name="valid_until" type="date" defaultValue={fieldValue(state, "valid_until", "")} /></Field>
            <Field label="Nº do documento/apólice" htmlFor="e_doc"><Input id="e_doc" name="document_number" defaultValue={fieldValue(state, "document_number")} /></Field>
            <div className="col-span-2"><PaymentSource id="e_source" accounts={accounts} cards={cards} value={src} onChange={setSrc} error={e.source} /></div>
          </div>
          {!src.startsWith("card:") && <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="paid" className="size-4 accent-brand-600" />Já foi pago</label>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Salvando...">Salvar</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

// ------------------------------ odômetro ------------------------------------
export function OdometerDialog({ vehicleId, current }: { vehicleId: string; current: number }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(addOdometerReading, () => setOpen(false));
  const e = state.fieldErrors ?? {};
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Gauge />Atualizar km</Button>
      {state.success && !open && <div className="basis-full"><FormMessage state={state} /></div>}
      <Modal open={open} onClose={() => setOpen(false)} title="Leitura do odômetro" description={`Atual: ${formatNumber(current, 1)} km. Leituras fora da ordem cronológica são recusadas.`}>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="vehicle_id" value={vehicleId} />
          <FormMessage state={state.error ? state : undefined} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Odômetro (km)" htmlFor="o_km" error={e.odometer}><Input id="o_km" name="odometer" inputMode="decimal" defaultValue={fieldValue(state, "odometer")} required /></Field>
            <Field label="Data e hora" htmlFor="o_at" error={e.read_at}><Input id="o_at" name="read_at" type="datetime-local" defaultValue={fieldValue(state, "read_at", nowLocal())} /></Field>
          </div>
          <Field label="Observação" htmlFor="o_notes"><Input id="o_notes" name="notes" defaultValue={fieldValue(state, "notes")} maxLength={200} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Salvando...">Registrar</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function NewMaintenanceLink({ vehicleId, type }: { vehicleId: string; type?: string }) {
  return (
    <Link href={`/veiculos/manutencao?veiculo=${vehicleId}${type ? `&tipo=${type}` : ""}`} className={buttonVariants({ size: "sm", variant: type ? "ghost" : "primary" })}>
      <Wrench />{type ? "Registrar" : "Nova manutenção"}
    </Link>
  );
}
