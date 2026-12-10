import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { LayoutTemplate, Sparkles } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { createPlan } from "../actions";
import { PlanForm } from "../plan-form";
import { NextCyclePanel } from "@/components/feedback/next-cycle-panel";

export const metadata: Metadata = { title: "Nova ficha" };

export default function NewPlanPage({ searchParams }: PageProps<"/treinador/fichas/nova">) {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Nova ficha" description="Depois você monta os exercícios de cada sessão." backHref="/treinador/fichas" backLabel="Fichas" />
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <NewPlan searchParams={searchParams as Promise<{ aluno?: string }>} />
      </Suspense>
    </div>
  );
}

async function NewPlan({ searchParams }: { searchParams: Promise<{ aluno?: string }> }) {
  const { aluno } = await searchParams;
  const { supabase } = await requireTrainer();
  const [{ data: students }, { data: templates }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, is_active")
      .eq("role", "student")
      .order("is_active", { ascending: false })
      .order("full_name"),
    supabase.from("workout_plans").select("id, name").eq("is_template", true).order("name"),
  ]);

  if (!students?.length && aluno !== "eu") {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-3 text-sm">
          <p>Cadastre um aluno antes de criar uma ficha.</p>
          <Link href="/treinador/alunos/novo" className={buttonVariants()}>
            Cadastrar aluno
          </Link>
        </CardContent>
      </Card>
    );
  }

  const knownStudent = (students ?? []).some((s) => s.id === aluno) ? aluno : undefined;

  return (
    <div className="flex flex-col gap-4">
    {knownStudent && <NextCyclePanel db={supabase} studentId={knownStudent} />}
    <Card>
      <CardContent>
        <Link
          href={`/treinador/fichas/ia${aluno ? `?aluno=${aluno}` : ""}`}
          className="mb-5 flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm text-brand-800 hover:bg-brand-100"
        >
          <Sparkles className="size-5 shrink-0" />
          <span>
            <strong>Quer ajuda?</strong> Gere um rascunho da ficha com IA a partir do perfil do aluno.
          </span>
        </Link>
        {templates && templates.length > 0 && aluno !== "modelo" && (
          <div className="mb-5 rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm text-violet-900">
            <p className="flex items-center gap-2 font-medium">
              <LayoutTemplate className="size-4" /> Começar de uma ficha modelo
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {templates.map((t) => (
                <Link
                  key={t.id}
                  href={`/treinador/fichas/${t.id}?usar=1${aluno ? `&aluno=${aluno}` : ""}`}
                  className="rounded-full bg-surface px-3 py-1 ring-1 ring-violet-200 hover:bg-violet-100"
                >
                  {t.name}
                </Link>
              ))}
            </div>
          </div>
        )}
        <PlanForm
          action={createPlan}
          students={students ?? []}
          defaultStudentId={aluno === "modelo" || aluno === "eu" || (students ?? []).some((s) => s.id === aluno) ? aluno : undefined}
          submitLabel="Criar e montar ficha"
        />
      </CardContent>
    </Card>
    </div>
  );
}
