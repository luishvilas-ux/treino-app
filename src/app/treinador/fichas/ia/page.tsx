import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { isAiConfigured } from "@/lib/ai/plan-generator";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { AiPlanForm } from "./ai-plan-form";

export const metadata: Metadata = { title: "Gerar ficha com IA" };

// A IA pode levar até ~1-2 minutos para montar a ficha.
export const maxDuration = 300;

export default function AiPlanPage({ searchParams }: PageProps<"/treinador/fichas/ia">) {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Gerar ficha com IA"
        description="A IA monta um rascunho a partir do perfil do aluno e da sua biblioteca. Você revisa e ajusta antes de liberar."
        backHref="/treinador/fichas"
        backLabel="Fichas"
      />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <AiPlan searchParams={searchParams as Promise<{ aluno?: string }>} />
      </Suspense>
    </div>
  );
}

async function AiPlan({ searchParams }: { searchParams: Promise<{ aluno?: string }> }) {
  const { aluno } = await searchParams;
  const { supabase } = await requireTrainer();

  if (!isAiConfigured()) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3 text-sm">
          <div className="flex items-center gap-2 font-semibold">
            <KeyRound className="size-4" /> Falta configurar a chave da IA
          </div>
          <p className="text-zinc-600">
            Para usar esta função, crie uma chave de API em <strong>console.anthropic.com</strong> e cadastre-a na
            Vercel como variável de ambiente <code className="rounded bg-zinc-100 px-1">ANTHROPIC_API_KEY</code>{" "}
            (marcada como secreta). Depois, faça um novo deploy.
          </p>
          <Link href="/treinador/fichas/nova" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
            Criar ficha manualmente
          </Link>
        </CardContent>
      </Card>
    );
  }

  const [{ data: students }, { count }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, is_active, goal, notes")
      .eq("role", "student")
      .order("is_active", { ascending: false })
      .order("full_name"),
    supabase.from("exercises").select("id", { count: "exact", head: true }).eq("is_archived", false),
  ]);

  if (!students?.length) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-3 text-sm">
          <p>Cadastre um aluno antes de gerar uma ficha.</p>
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
        <AiPlanForm
          students={students}
          libraryCount={count ?? 0}
          defaultStudentId={students.some((s) => s.id === aluno) ? aluno : undefined}
        />
      </CardContent>
    </Card>
  );
}
