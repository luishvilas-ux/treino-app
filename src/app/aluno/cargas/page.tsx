import { Suspense } from "react";
import type { Metadata } from "next";
import { requireStudent } from "@/lib/dal";
import { getLoadHistory, LoadHistory } from "@/components/workout/load-history";
import { ListSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Minhas cargas" };

export default function StudentLoadsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Minhas cargas</h1>
        <p className="text-sm text-zinc-500">Última carga e evolução de cada exercício. Toque para ver o histórico.</p>
      </div>
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Loads />
      </Suspense>
    </div>
  );
}

async function Loads() {
  const { profile, supabase } = await requireStudent();
  const data = await getLoadHistory(supabase, profile.id);
  return <LoadHistory data={data} emptyText="Quando você registrar cargas nos treinos, a evolução de cada exercício aparece aqui." />;
}
