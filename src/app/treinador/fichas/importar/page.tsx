import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { ImportPlanForm } from "./import-plan-form";

export const metadata: Metadata = { title: "Importar ficha do Claude" };

export default function ImportPlanPage({ searchParams }: PageProps<"/treinador/fichas/importar">) {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Importar ficha do Claude"
        description="Gere o treino no Claude com seus livros e estudos, cole aqui e valide no app antes de liberar ao aluno."
        backHref="/treinador/fichas"
        backLabel="Fichas"
      />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <ImportPlan searchParams={searchParams as Promise<{ aluno?: string }>} />
      </Suspense>
    </div>
  );
}

async function ImportPlan({ searchParams }: { searchParams: Promise<{ aluno?: string }> }) {
  const { aluno } = await searchParams;
  const { supabase } = await requireTrainer();

  const [{ data: students }, { data: library }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, is_active, goal, notes")
      .eq("role", "student")
      .order("is_active", { ascending: false })
      .order("full_name"),
    supabase.from("exercises").select("name").eq("is_archived", false).order("name"),
  ]);

  if (!students?.length) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-3 text-sm">
          <p>Cadastre um aluno antes de importar uma ficha.</p>
          <Link href="/treinador/alunos/novo" className={buttonVariants()}>
            Cadastrar aluno
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <ImportPlanForm
          students={students}
          library={(library ?? []).map((e) => e.name)}
          defaultStudentId={students.some((s) => s.id === aluno) ? aluno : undefined}
        />
      </CardContent>
    </Card>
  );
}
