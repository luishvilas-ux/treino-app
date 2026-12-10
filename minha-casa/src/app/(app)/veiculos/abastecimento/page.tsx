import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { FuelForm } from "@/components/vehicles/vehicle-forms";
import { loadVehicleFormData } from "../data";
import type { FuelLogRow } from "@/lib/types";

export const metadata: Metadata = { title: "Abastecimento" };

export default async function FuelPage({ searchParams }: PageProps<"/veiculos/abastecimento">) {
  const sp = (await searchParams) as Record<string, string | undefined>;
  const { supabase, family } = await requireFamily();
  const data = await loadVehicleFormData(supabase, family.id);
  let log: FuelLogRow | undefined;
  if (sp.id) {
    const { data: row } = await supabase.from("fuel_logs").select("*").eq("id", sp.id).eq("family_id", family.id).maybeSingle<FuelLogRow>();
    if (!row) notFound();
    log = row;
    // Veículo arquivado continua editável no próprio registro.
    if (!data.vehicles.some((v) => v.id === row.vehicle_id)) {
      const { data: v } = await supabase.from("vehicles").select("id, nickname, fuel_type, current_odometer").eq("id", row.vehicle_id).single();
      if (v) data.vehicles.push(v);
    }
  }
  const vehicleId = log?.vehicle_id ?? (data.vehicles.some((v) => v.id === sp.veiculo) ? sp.veiculo : undefined);
  const back = vehicleId ? `/veiculos/${vehicleId}?aba=abastecimentos` : "/veiculos";
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={log ? "Editar abastecimento" : "Novo abastecimento"} backHref={back} />
      {data.vehicles.length === 0 ? (
        <Card><CardContent className="flex flex-col items-start gap-3 text-sm">Cadastre um veículo antes de registrar abastecimentos.<Link href="/veiculos" className={buttonVariants({ size: "sm" })}>Ir para Veículos</Link></CardContent></Card>
      ) : (
        <Card><CardContent><FuelForm {...data} log={log} defaultVehicleId={vehicleId} back={back} /></CardContent></Card>
      )}
    </div>
  );
}
