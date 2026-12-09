import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireStudent } from "@/lib/dal";
import { getPrintablePlan } from "@/lib/plan-print-data";
import { PlanPrint } from "@/components/plan/plan-print";
import { ListSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Minha ficha" };

export default function StudentPrintPlanPage({ params }: PageProps<"/aluno/ficha/[planId]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  const { supabase } = await requireStudent();
  const plan = await getPrintablePlan(supabase, planId);
  if (!plan) notFound();
  // O aluno compartilha com quem quiser: sem número pré-definido.
  return <PlanPrint plan={{ ...plan, studentPhone: null }} backHref="/aluno" />;
}
