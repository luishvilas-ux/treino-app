import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, CheckCircle2, Fuel, Pencil, Trash2 } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Amount } from "@/components/layout/ui-prefs";
import {
  NewMaintenanceLink, OdometerDialog, PlanDialog, VehicleDialog, VehicleExpenseDialog,
} from "@/components/vehicles/vehicle-forms";
import {
  deleteFuelLog, deleteMaintenance, deleteOdometerReading, deletePlan, deleteVehicleExpense, payVehicleExpense, setVehicleStatus,
} from "../actions";
import { consumptionOf } from "../data";
import { formatKm, formatNumber, formatPricePerLiter } from "@/lib/numbers";
import { toCents } from "@/lib/money";
import { formatDate, formatDateTime, todayISO } from "@/lib/dates";
import { WAITING_MESSAGE } from "@/lib/fuel";
import { cn } from "@/lib/utils";
import {
  FUEL_LABEL, MAINTENANCE_TYPE_LABEL, VEHICLE_EXPENSE_LABEL, VEHICLE_FUEL_LABEL, VEHICLE_TYPE_LABEL,
  type FuelLogRow, type MaintenanceRow, type PlanStatus, type Vehicle, type VehicleExpenseRow,
} from "@/lib/types";

export const metadata: Metadata = { title: "Veículo" };

const TABS = [
  ["resumo", "Resumo"], ["abastecimentos", "Abastecimentos"], ["manutencoes", "Manutenções"],
  ["documentos", "Documentos e despesas"], ["odometro", "Odômetro"],
] as const;
const PLAN_BADGE = {
  overdue: { tone: "danger", label: "Vencida" }, due_soon: { tone: "warning", label: "Próxima" },
  ok: { tone: "success", label: "Em dia" }, unknown: { tone: "neutral", label: "Sem histórico" },
} as const;

export default async function VehiclePage({ params, searchParams }: PageProps<"/veiculos/[id]">) {
  const { id } = await params;
  const sp = (await searchParams) as Record<string, string | undefined>;
  const tab = TABS.some(([k]) => k === sp.aba) ? sp.aba! : "resumo";
  const { supabase, family } = await requireFamily();
  const { data: vehicle } = await supabase.from("vehicles").select("*").eq("id", id).eq("family_id", family.id).maybeSingle<Vehicle>();
  if (!vehicle) notFound();

  const year = Number(todayISO().slice(0, 4));
  const [{ data: logs }, { data: maints }, { data: plans }, { data: exps }, { data: reads }, { data: txs }, { data: accs }, { data: cards }, { data: mems }] = await Promise.all([
    supabase.from("fuel_logs").select("*").eq("vehicle_id", id).order("filled_at", { ascending: false }),
    supabase.from("vehicle_maintenances").select("*").eq("vehicle_id", id).order("service_date", { ascending: false }),
    supabase.from("v_maintenance_plan_status").select("*").eq("vehicle_id", id).order("label"),
    supabase.from("vehicle_expenses").select("*").eq("vehicle_id", id).order("expense_date", { ascending: false }),
    supabase.from("odometer_readings").select("*").eq("vehicle_id", id).order("read_at", { ascending: false }).limit(50),
    supabase.from("transactions").select("amount, kind, source_type, competence_date").eq("vehicle_id", id).neq("status", "canceled").gte("competence_date", `${year}-01-01`),
    supabase.from("accounts").select("id, name").eq("family_id", family.id).eq("archived", false).order("name"),
    supabase.from("credit_cards").select("id, name").eq("family_id", family.id).eq("archived", false).order("name"),
    supabase.from("family_members").select("id, display_name").eq("family_id", family.id).eq("active", true).order("display_name"),
  ]);
  const fuel = (logs ?? []) as FuelLogRow[];
  const maintenances = (maints ?? []) as MaintenanceRow[];
  const planList = (plans ?? []) as PlanStatus[];
  const expenses = (exps ?? []) as VehicleExpenseRow[];
  const accounts = accs ?? [];
  const cardList = cards ?? [];
  const c = consumptionOf(fuel);
  const intervalByEnd = new Map(c.intervals.map((i) => [i.toLogId, i]));
  const yearTx = txs ?? [];
  const sumBy = (f: (t: { source_type: string }) => boolean) => yearTx.filter(f).reduce((s, t) => s + (t.kind === "refund" ? -1 : 1) * toCents(t.amount), 0);
  const costFuel = sumBy((t) => t.source_type === "fuel");
  const costMaint = sumBy((t) => t.source_type === "vehicle_maintenance");
  const costTotal = sumBy(() => true);
  const pendingExpenses = expenses.filter((e) => e.status === "pending");
  const acq = toCents(vehicle.acquisition_value);
  const mkt = toCents(vehicle.market_value);
  const ageYears = vehicle.acquisition_date ? Math.max(1 / 12, (Date.parse(todayISO()) - Date.parse(vehicle.acquisition_date)) / (365.25 * 864e5)) : null;
  const back = (t: string) => `/veiculos/${id}?aba=${t}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={vehicle.nickname} backHref="/veiculos" backLabel="Veículos"
        description={[VEHICLE_TYPE_LABEL[vehicle.vehicle_type], vehicle.brand, vehicle.model, vehicle.version, vehicle.model_year, vehicle.plate, VEHICLE_FUEL_LABEL[vehicle.fuel_type]].filter(Boolean).join(" · ")}
        actions={<>
          {vehicle.status === "active" && <Link href={`/veiculos/abastecimento?veiculo=${id}`} className={buttonVariants({ size: "sm" })}><Fuel />Abastecer</Link>}
          <OdometerDialog vehicleId={id} current={Number(vehicle.current_odometer)} />
          <VehicleDialog vehicle={vehicle} members={mems ?? []} />
          <ActionForm action={setVehicleStatus} confirm={vehicle.status === "active" ? "Arquivar este veículo (vendido/inativo)? O histórico é mantido." : undefined}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="status" value={vehicle.status === "active" ? "sold" : "active"} />
            <SubmitButton size="sm" variant="ghost">{vehicle.status === "active" ? <><Archive />Vendido/arquivar</> : <><ArchiveRestore />Reativar</>}</SubmitButton>
          </ActionForm>
        </>} />

      <nav aria-label="Seções do veículo" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {TABS.map(([k, l]) => (
          <Link key={k} href={back(k)} aria-current={tab === k ? "page" : undefined}
            className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm", tab === k ? "bg-brand-600 text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200")}>{l}</Link>
        ))}
      </nav>

      {tab === "resumo" && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Odômetro atual" value={formatKm(vehicle.current_odometer)} />
            <Kpi label="Consumo médio" value={c.avgKmPerLiter ? `${formatNumber(c.avgKmPerLiter)} km/L` : "—"} hint={c.avgLitersPer100km ? `${formatNumber(c.avgLitersPer100km)} L/100 km` : c.message ?? undefined} />
            <Kpi label="Custo por km (combustível)" value={c.avgCostPerKm ? <Amount value={c.avgCostPerKm} /> : "—"} hint={c.avgPricePerLiter ? `Preço médio ${formatPricePerLiter(c.avgPricePerLiter)}` : undefined} />
            <Kpi label={`Gasto em ${year}`} value={<Amount value={costTotal / 100} />} hint={<>Combustível <Amount value={costFuel / 100} /> · Manutenção <Amount value={costMaint / 100} /></>} />
          </div>
          {c.lastVsAvgPct !== null && Math.abs(c.lastVsAvgPct) >= 15 && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              O último tanque rendeu {Math.abs(Math.round(c.lastVsAvgPct))}% {c.lastVsAvgPct < 0 ? "menos" : "mais"} que a média. {c.lastVsAvgPct < 0 ? "Vale conferir calibragem dos pneus, filtros e o tipo de combustível." : ""}
            </p>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Manutenção preventiva</CardTitle><PlanDialog vehicleId={id} /></CardHeader>
              <CardContent className="py-2">
                {planList.length === 0 ? <p className="py-2 text-sm text-zinc-500">Cadastre planos (ex.: troca de óleo a cada 10.000 km ou 12 meses) para receber alertas.</p> : (
                  <ul className="divide-y divide-zinc-100">
                    {planList.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 font-medium">{p.label}<Badge tone={PLAN_BADGE[p.plan_status].tone}>{PLAN_BADGE[p.plan_status].label}</Badge></p>
                          <p className="text-xs text-zinc-500">
                            {[p.interval_km && `a cada ${formatKm(p.interval_km)}`, p.interval_months && `${p.interval_months} meses`].filter(Boolean).join(" ou ")}
                            {(p.next_date || p.next_odometer) && <> · próxima: {[p.next_odometer && formatKm(p.next_odometer), p.next_date && formatDate(p.next_date)].filter(Boolean).join(" ou ")}</>}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center">
                          <NewMaintenanceLink vehicleId={id} type={p.maintenance_type} />
                          <PlanDialog vehicleId={id} plan={p} />
                          <ActionForm action={deletePlan} confirm={`Desativar o plano "${p.label}"?`}>
                            <input type="hidden" name="id" value={p.id} />
                            <SubmitButton variant="ghost" size="icon-sm" aria-label={`Desativar ${p.label}`}><Trash2 /></SubmitButton>
                          </ActionForm>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Contas e documentos pendentes</CardTitle></CardHeader>
              <CardContent className="py-2">
                {pendingExpenses.length === 0 ? <p className="py-2 text-sm text-zinc-500">Nada pendente.</p> : (
                  <ul className="divide-y divide-zinc-100">
                    {pendingExpenses.slice(0, 6).map((e) => (
                      <li key={e.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                        <div className="min-w-0"><p className="truncate">{e.description || VEHICLE_EXPENSE_LABEL[e.expense_type]}</p><p className="text-xs text-zinc-500">{e.card_id ? "No cartão" : `Vence ${formatDate(e.due_date)}`}</p></div>
                        <Amount value={e.amount} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            {(acq > 0 || mkt > 0) && (
              <Card>
                <CardHeader><CardTitle>Valor e depreciação estimada</CardTitle></CardHeader>
                <CardContent className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-xs text-zinc-500">Aquisição</p><Amount value={acq / 100} className="font-medium" />{vehicle.acquisition_date && <p className="text-xs text-zinc-500">em {formatDate(vehicle.acquisition_date)}</p>}</div>
                  <div><p className="text-xs text-zinc-500">Valor de mercado informado</p>{mkt > 0 ? <Amount value={mkt / 100} className="font-medium" /> : <span>—</span>}</div>
                  {acq > 0 && mkt > 0 && (
                    <div className="col-span-2 rounded-lg bg-zinc-50 p-2">
                      Depreciação: <Amount value={(acq - mkt) / 100} className="font-semibold" /> ({formatNumber(((acq - mkt) / acq) * 100, 1)}%)
                      {ageYears && <> · cerca de <Amount value={(acq - mkt) / 100 / ageYears} /> por ano</>}
                      <p className="text-xs text-zinc-500">Estimativa a partir do valor de mercado que você informou (ex.: tabela FIPE).</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}

      {tab === "abastecimentos" && (
        <Card>
          <CardHeader><CardTitle>Abastecimentos</CardTitle><Link href={`/veiculos/abastecimento?veiculo=${id}`} className={buttonVariants({ size: "sm" })}><Fuel />Novo</Link></CardHeader>
          <CardContent className="flex flex-col gap-3 py-2">
            {c.hasData ? (
              <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <Mini label="Média" value={`${formatNumber(c.avgKmPerLiter)} km/L`} />
                <Mini label="Melhor tanque" value={c.best ? `${formatNumber(c.best.kmPerLiter)} km/L` : "—"} />
                <Mini label="Pior tanque" value={c.worst ? `${formatNumber(c.worst.kmPerLiter)} km/L` : "—"} />
                <Mini label="Litros no total" value={`${formatNumber(c.totalLiters)} L`} />
                {c.byFuel.map((b) => <Mini key={b.fuelType} label={`Média – ${FUEL_LABEL[b.fuelType] ?? b.fuelType}`} value={`${formatNumber(b.kmPerLiter)} km/L`} />)}
              </div>
            ) : <p className="rounded-lg bg-zinc-50 p-3 text-sm text-zinc-600">{WAITING_MESSAGE}: registre dois abastecimentos com tanque cheio.</p>}
            {fuel.length === 0 ? <p className="py-2 text-sm text-zinc-500">Nenhum abastecimento registrado.</p> : (
              <ul className="divide-y divide-zinc-100">
                {fuel.map((l) => {
                  const iv = intervalByEnd.get(l.id);
                  return (
                    <li key={l.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{formatNumber(l.liters, 3)} L de {FUEL_LABEL[l.fuel_type] ?? l.fuel_type}{l.full_tank ? "" : " (parcial)"}{l.station ? ` · ${l.station}` : ""}</p>
                        <p className="text-xs text-zinc-500">
                          {formatDateTime(l.filled_at)} · {formatKm(l.odometer)} · {formatPricePerLiter(l.price_per_liter)}
                          {iv && <> · <b className={iv.mixed ? "" : "text-zinc-700"}>{formatNumber(iv.kmPerLiter)} km/L</b> em {formatKm(iv.distance)}{iv.mixed ? " (combustíveis misturados)" : ""}</>}
                          {c.invalidLogIds.includes(l.id) && <span className="text-red-700"> · odômetro fora de ordem</span>}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center">
                        <Amount value={l.total_amount} />
                        <Link href={`/veiculos/abastecimento?id=${l.id}`} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label="Editar abastecimento"><Pencil /></Link>
                        <ActionForm action={deleteFuelLog} confirm="Excluir este abastecimento? A despesa vinculada também é excluída e o consumo é recalculado.">
                          <input type="hidden" name="id" value={l.id} />
                          <SubmitButton variant="ghost" size="icon-sm" aria-label="Excluir abastecimento"><Trash2 /></SubmitButton>
                        </ActionForm>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "manutencoes" && (
        <Card>
          <CardHeader><CardTitle>Histórico de manutenções</CardTitle><div className="flex gap-2"><PlanDialog vehicleId={id} /><NewMaintenanceLink vehicleId={id} /></div></CardHeader>
          <CardContent className="py-2">
            {maintenances.length === 0 ? <p className="py-2 text-sm text-zinc-500">Nenhuma manutenção registrada.</p> : (
              <ul className="divide-y divide-zinc-100">
                {maintenances.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{MAINTENANCE_TYPE_LABEL[m.maintenance_type] ?? m.maintenance_type}{m.description ? ` – ${m.description}` : ""}</p>
                      <p className="text-xs text-zinc-500">
                        {formatDate(m.service_date)}{m.odometer ? ` · ${formatKm(m.odometer)}` : ""} · {m.kind === "preventive" ? "preventiva" : "corretiva"}{m.provider ? ` · ${m.provider}` : ""}
                        {m.warranty_until && ` · garantia até ${formatDate(m.warranty_until)}`}{!m.paid && " · a pagar"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <Amount value={m.total_cost} />
                      <Link href={`/veiculos/manutencao?id=${m.id}`} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label="Editar manutenção"><Pencil /></Link>
                      <ActionForm action={deleteMaintenance} confirm="Excluir esta manutenção? A despesa vinculada também é excluída.">
                        <input type="hidden" name="id" value={m.id} />
                        <SubmitButton variant="ghost" size="icon-sm" aria-label="Excluir manutenção"><Trash2 /></SubmitButton>
                      </ActionForm>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "documentos" && (
        <Card>
          <CardHeader><CardTitle>Documentação e despesas</CardTitle><VehicleExpenseDialog vehicleId={id} accounts={accounts} cards={cardList} /></CardHeader>
          <CardContent className="py-2">
            {expenses.length === 0 ? <p className="py-2 text-sm text-zinc-500">IPVA, licenciamento, seguro, multas, pedágios e estacionamento aparecem aqui.</p> : (
              <ul className="divide-y divide-zinc-100">
                {expenses.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 truncate font-medium">{e.description || VEHICLE_EXPENSE_LABEL[e.expense_type]}
                        <Badge tone={e.status === "paid" ? "success" : e.due_date && e.due_date < todayISO() && !e.card_id ? "danger" : "neutral"}>
                          {e.status === "paid" ? "Pago" : e.card_id ? "No cartão" : e.due_date && e.due_date < todayISO() ? "Vencido" : "A pagar"}
                        </Badge>
                      </p>
                      <p className="text-xs text-zinc-500">{VEHICLE_EXPENSE_LABEL[e.expense_type]} · {formatDate(e.expense_date)}{e.due_date && e.status !== "paid" ? ` · vence ${formatDate(e.due_date)}` : ""}{e.valid_until ? ` · válido até ${formatDate(e.valid_until)}` : ""}{e.document_number ? ` · nº ${e.document_number}` : ""}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Amount value={e.amount} />
                      {e.status === "pending" && !e.card_id && accounts.length > 0 && (
                        <ActionForm action={payVehicleExpense} className="flex items-center gap-1">
                          <input type="hidden" name="id" value={e.id} />
                          <Select name="account_id" aria-label="Conta de pagamento" className="h-8 w-32 text-xs" defaultValue={accounts[0].id}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
                          <SubmitButton size="sm" variant="outline"><CheckCircle2 />Pagar</SubmitButton>
                        </ActionForm>
                      )}
                      <ActionForm action={deleteVehicleExpense} confirm="Excluir este registro? O lançamento financeiro vinculado também é excluído.">
                        <input type="hidden" name="id" value={e.id} />
                        <SubmitButton variant="ghost" size="icon-sm" aria-label="Excluir"><Trash2 /></SubmitButton>
                      </ActionForm>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "odometro" && (
        <Card>
          <CardHeader><CardTitle>Leituras do odômetro</CardTitle><OdometerDialog vehicleId={id} current={Number(vehicle.current_odometer)} /></CardHeader>
          <CardContent className="py-2">
            <p className="py-2 text-sm text-zinc-600">Abastecimentos e manutenções também registram a quilometragem. Na aquisição: {formatKm(vehicle.acquisition_odometer)}.</p>
            {(reads ?? []).length === 0 ? <p className="py-2 text-sm text-zinc-500">Nenhuma leitura avulsa.</p> : (
              <ul className="divide-y divide-zinc-100">
                {(reads ?? []).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <div><p className="font-medium">{formatKm(r.odometer)}</p><p className="text-xs text-zinc-500">{formatDateTime(r.read_at)}{r.notes ? ` · ${r.notes}` : ""}</p></div>
                    <ActionForm action={deleteOdometerReading} confirm="Excluir esta leitura?">
                      <input type="hidden" name="id" value={r.id} />
                      <SubmitButton variant="ghost" size="icon-sm" aria-label="Excluir leitura"><Trash2 /></SubmitButton>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <Card><CardContent className="flex flex-col gap-1">
      <p className="text-xs text-zinc-500">{label}</p>
      <div className="text-xl font-semibold">{value}</div>
      {hint && <div className="text-xs text-zinc-500">{hint}</div>}
    </CardContent></Card>
  );
}
function Mini({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-zinc-50 p-2"><p className="text-xs text-zinc-500">{label}</p><p className="font-semibold">{value}</p></div>;
}
