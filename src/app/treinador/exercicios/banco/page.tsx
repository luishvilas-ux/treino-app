import { Suspense } from "react";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { EXERCISE_CATALOG, normalizeName } from "@/lib/exercise-catalog";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { CatalogPicker } from "./catalog-picker";

export const metadata: Metadata = { title: "Banco de exercícios" };

export default function CatalogPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Banco de exercícios"
        description={`${EXERCISE_CATALOG.length} exercícios prontos, com dicas de execução. Escolha os que quiser e eles entram na sua biblioteca, onde você pode editar e adicionar vídeo.`}
        backHref="/treinador/exercicios"
        backLabel="Biblioteca"
      />
      <Suspense fallback={<ListSkeleton rows={8} />}>
        <Catalog />
      </Suspense>
    </div>
  );
}

async function Catalog() {
  const { supabase } = await requireTrainer();
  const { data } = await supabase.from("exercises").select("name").eq("is_archived", false);
  const owned = (data ?? []).map((e) => normalizeName(e.name));
  return <CatalogPicker owned={owned} />;
}
