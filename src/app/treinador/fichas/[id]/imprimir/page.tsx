import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { getPrintablePlan } from "@/lib/plan-print-data";
import { PlanPrint } from "@/components/plan/plan-print";
import { ListSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Imprimir ficha" };

export default function PrintPlanPage({ params }: PageProps<"/treinador/fichas/[id]/imprimir">) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireTrainer();
  const plan = await getPrintablePlan(supabase, id);
  if (!plan) notFound();
  return <PlanPrint plan={plan} backHref={`/treinador/fichas/${id}`} />;
}
