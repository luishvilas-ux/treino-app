import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { MaintenanceForm } from "@/components/vehicles/vehicle-forms";
import { loadVehicleFormData } from "../data";
import { MAINTENANCE_TYPE_LABEL, type MaintenanceRow } from "@/lib/types";

export const metadata: Metadata = { title: "Manutenção" };

export default async function MaintenancePage({ searchParams }: PageProps<"/veiculos/manutencao">) {
  const sp = (await searchParams) as Record<string, string | undefined>;
  const { supabase, family } = await requireFamily();
  const data = await loadVehicleFormData(supabase, family.id);
  let item: MaintenanceRow | undefined;
  if (sp.id) {
    const { data: row } = await supabase.from("vehicle_maintenances").select("*").eq("id", sp.id).eq("family_id", family.id).maybeSingle<MaintenanceRow>();
    if (!row) notFound();
    item = row;
    if (!data.vehicles.some((v) => v.id === row.vehicle_id)) {
      const { data: v } = await supabase.from("vehicles").select("id, nickname, fuel_type, current_odometer").eq("id", row.vehicle_id).single();
      if (v) data.vehicles.push(v);
    }
  }
  const vehicleId = item?.vehicle_id ?? (data.vehicles.some((v) => v.id === sp.veiculo) ? sp.veiculo : undefined);
  const type = sp.tipo && sp.tipo in MAINTENANCE_TYPE_LABEL ? sp.tipo : undefined;
  const back = vehicleId ? `/veiculos/${vehicleId}?aba=manutencoes` : "/veiculos";
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={item ? "Editar manutenção" : "Nova manutenção"} backHref={back} />
      {data.vehicles.length === 0 ? (
        <Card><CardContent className="flex flex-col items-start gap-3 text-sm">Cadastre um veículo antes de registrar manutenções.<Link href="/veiculos" className={buttonVariants({ size: "sm" })}>Ir para Veículos</Link></CardContent></Card>
      ) : (
        <Card><CardContent><MaintenanceForm {...data} item={item} defaultVehicleId={vehicleId} defaultType={type} back={back} /></CardContent></Card>
      )}
    </div>
  );
}
