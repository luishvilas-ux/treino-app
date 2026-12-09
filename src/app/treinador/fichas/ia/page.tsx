import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { CreditCard, ExternalLink, KeyRound, Rocket } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { AI_LINKS, isAiConfigured } from "@/lib/ai/plan-generator";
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
        <CardContent className="flex flex-col gap-4 text-sm">
          <div className="flex items-center gap-2 font-semibold">
            <KeyRound className="size-4" /> Falta configurar a chave da IA
          </div>
          <p className="text-zinc-600">Faça uma vez só, nesta ordem (cada botão abre em outra aba):</p>
          <ol className="flex flex-col gap-3">
            <SetupStep n={1} title="Coloque créditos (pré-pago, sem mensalidade)" href={AI_LINKS.billing} icon={<CreditCard />} label="Abrir créditos">
              Crie a conta se ainda não tiver. Deixe a recarga automática desligada.
            </SetupStep>
            <SetupStep n={2} title="Crie uma chave e copie" href={AI_LINKS.keys} icon={<KeyRound />} label="Abrir chaves">
              Clique em &quot;Create Key&quot;, dê o nome &quot;treino-app&quot; e copie a chave (começa com sk-ant-).
            </SetupStep>
            <SetupStep n={3} title="Cole na Vercel e publique" href={AI_LINKS.vercel} icon={<Rocket />} label="Abrir Vercel">
              Projeto treino-app → Settings → Environment Variables. Nome{" "}
              <code className="rounded bg-zinc-100 px-1">ANTHROPIC_API_KEY</code>, valor: a chave (deixe secreta, sem
              &quot;Change to Config&quot;). Salve e faça Redeploy em Deployments.
            </SetupStep>
          </ol>
          <Link href="/treinador/fichas/nova" className={buttonVariants({ variant: "ghost", className: "w-fit" })}>
            Por enquanto, criar ficha manualmente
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

function SetupStep({
  n,
  title,
  href,
  icon,
  label,
  children,
}: {
  n: number;
  title: string;
  href: string;
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3 rounded-xl border border-zinc-200 p-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <p className="font-medium text-zinc-900">{title}</p>
          <p className="mt-0.5 text-zinc-600">{children}</p>
        </div>
        <a href={href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}>
          {icon} {label} <ExternalLink className="text-zinc-400" />
        </a>
      </div>
    </li>
  );
}
