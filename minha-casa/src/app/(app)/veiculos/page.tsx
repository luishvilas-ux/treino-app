import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Car, ChevronRight, Fuel, Wrench } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Amount } from "@/components/layout/ui-prefs";
import { VehicleDialog } from "@/components/vehicles/vehicle-forms";
import { consumptionOf } from "./data";
import { formatKm, formatNumber } from "@/lib/numbers";
import { toCents } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { VEHICLE_TYPE_LABEL, type FuelLogRow, type PlanStatus, type Vehicle } from "@/lib/types";

export const metadata: Metadata = { title: "Veículos" };

export default async function VehiclesPage({ searchParams }: PageProps<"/veiculos">) {
  const sp = (await searchParams) as Record<string, string | undefined>;
  const year = sp.ano && /^\d{4}$/.test(sp.ano) ? Number(sp.ano) : Number(todayISO().slice(0, 4));
  const { supabase, family } = await requireFamily();
  const [{ data: vs }, { data: logs }, { data: txs }, { data: plans }, { data: mems }] = await Promise.all([
    supabase.from("vehicles").select("*").eq("family_id", family.id).order("status").order("nickname"),
    supabase.from("fuel_logs").select("*").eq("family_id", family.id),
    supabase.from("transactions").select("vehicle_id, amount, kind, source_type").eq("family_id", family.id).not("vehicle_id", "is", null)
      .neq("status", "canceled").gte("competence_date", `${year}-01-01`).lte("competence_date", `${year}-12-31`),
    supabase.from("v_maintenance_plan_status").select("*").eq("family_id", family.id),
    supabase.from("family_members").select("id, display_name").eq("family_id", family.id).eq("active", true).order("display_name"),
  ]);
  const vehicles = (vs ?? []) as Vehicle[];
  const members = mems ?? [];
  const fuelRows = (logs ?? []) as FuelLogRow[];

  const stats = vehicles.map((v) => {
    const c = consumptionOf(fuelRows.filter((l) => l.vehicle_id === v.id));
    const mine = (txs ?? []).filter((t) => t.vehicle_id === v.id);
    const sum = (f: (t: { source_type: string }) => boolean) => mine.filter(f).reduce((s, t) => s + (t.kind === "refund" ? -1 : 1) * toCents(t.amount), 0);
    const fuel = sum((t) => t.source_type === "fuel");
    const maint = sum((t) => t.source_type === "vehicle_maintenance");
    const total = sum(() => true);
    const alerts = ((plans ?? []) as PlanStatus[]).filter((p) => p.vehicle_id === v.id && (p.plan_status === "overdue" || p.plan_status === "due_soon"));
    return { v, c, fuel, maint, other: total - fuel - maint, total, alerts };
  });
  const active = stats.filter((s) => s.v.status === "active");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Veículos" description={`Custos de ${year} (lançamentos vinculados aos veículos).`}
        actions={<>
          {active.length > 0 && <Link href="/veiculos/abastecimento" className={buttonVariants({ size: "sm", variant: "outline" })}><Fuel />Abastecimento</Link>}
          {active.length > 0 && <Link href="/veiculos/manutencao" className={buttonVariants({ size: "sm", variant: "outline" })}><Wrench />Manutenção</Link>}
          <VehicleDialog members={members} />
        </>} />

      {vehicles.length === 0 ? (
        <EmptyState icon={Car} title="Nenhum veículo cadastrado" description="Cadastre carros e motos para controlar abastecimentos, consumo, manutenções e documentação." action={<VehicleDialog members={members} />} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stats.map(({ v, c, total, alerts }) => (
              <Link key={v.id} href={`/veiculos/${v.id}`} className={v.status !== "active" ? "opacity-60" : undefined}>
                <Card className="h-full transition-shadow hover:shadow-md">
                  <CardContent className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{v.nickname}</p>
                        <p className="truncate text-xs text-zinc-500">{[VEHICLE_TYPE_LABEL[v.vehicle_type], v.brand, v.model, v.model_year, v.plate].filter(Boolean).join(" · ")}{v.status === "sold" ? " · vendido" : v.status === "inactive" ? " · inativo" : ""}</p>
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-zinc-400" />
                    </div>
                    <dl className="grid grid-cols-3 gap-2 text-sm">
                      <div><dt className="text-xs text-zinc-500">Odômetro</dt><dd className="font-medium">{formatKm(v.current_odometer)}</dd></div>
                      <div><dt className="text-xs text-zinc-500">Consumo</dt><dd className="font-medium">{c.avgKmPerLiter ? `${formatNumber(c.avgKmPerLiter)} km/L` : "—"}</dd></div>
                      <div><dt className="text-xs text-zinc-500">Gasto no ano</dt><dd className="font-medium"><Amount value={total / 100} /></dd></div>
                    </dl>
                    {alerts.length > 0 && (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-amber-800"><AlertTriangle className="size-3.5" />{alerts.length === 1 ? `Manutenção: ${alerts[0].label}` : `${alerts.length} manutenções a fazer`}</p>
                    )}
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>

          {active.length > 1 && (
            <Card>
              <CardHeader><CardTitle>Comparativo entre veículos ({year})</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto py-2">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-left text-xs text-zinc-500">
                    <tr><th className="py-2 font-medium">Veículo</th><th className="text-right font-medium">Consumo médio</th><th className="text-right font-medium">Custo/km (combustível)</th><th className="text-right font-medium">Combustível</th><th className="text-right font-medium">Manutenção</th><th className="text-right font-medium">Outros</th><th className="text-right font-medium">Total</th></tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {active.map(({ v, c, fuel, maint, other, total }) => (
                      <tr key={v.id}>
                        <td className="py-2 font-medium">{v.nickname}</td>
                        <td className="text-right">{c.avgKmPerLiter ? `${formatNumber(c.avgKmPerLiter)} km/L` : "—"}</td>
                        <td className="text-right">{c.avgCostPerKm ? <Amount value={c.avgCostPerKm} /> : "—"}</td>
                        <td className="text-right"><Amount value={fuel / 100} /></td>
                        <td className="text-right"><Amount value={maint / 100} /></td>
                        <td className="text-right"><Amount value={other / 100} /></td>
                        <td className="text-right font-semibold"><Amount value={total / 100} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
          {active.some((s) => !s.c.hasData) && <p className="text-xs text-zinc-500"><Badge>Consumo</Badge> O consumo aparece após dois abastecimentos com tanque cheio.</p>}
        </>
      )}
    </div>
  );
}
