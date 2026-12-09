import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight, Plus, Search, Users } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { FormMessage } from "@/components/ui/form-message";
import { initials } from "@/components/trainer/user-menu";

export const metadata: Metadata = { title: "Alunos" };

type Search = { q?: string; status?: string; excluido?: string };

export default function StudentsPage({ searchParams }: PageProps<"/treinador/alunos">) {
  return (
    <>
      <PageHeader
        title="Alunos"
        actions={
          <Link href="/treinador/alunos/novo" className={buttonVariants()}>
            <Plus /> Novo aluno
          </Link>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <StudentsList searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </>
  );
}

/** Remove caracteres que têm significado na sintaxe de filtros do PostgREST. */
function sanitizeSearch(q: string) {
  return q.replace(/[,()*%\\]/g, " ").trim().slice(0, 60);
}

async function StudentsList({ searchParams }: { searchParams: Promise<Search> }) {
  const { q = "", status = "ativos", excluido } = await searchParams;
  const { supabase } = await requireTrainer();

  let query = supabase
    .from("profiles")
    .select("id, full_name, email, goal, notes, is_active, plans:workout_plans!workout_plans_student_id_fkey(id, is_active)")
    .eq("role", "student")
    .order("full_name");

  if (status === "ativos") query = query.eq("is_active", true);
  if (status === "inativos") query = query.eq("is_active", false);
  const term = sanitizeSearch(q);
  if (term) query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%`);

  const { data: students, error } = await query;

  return (
    <div className="flex flex-col gap-4">
      {excluido && <FormMessage state={{ success: "Aluno excluído." }} />}

      <form className="flex flex-col gap-2 sm:flex-row" role="search">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input name="q" defaultValue={q} placeholder="Buscar por nome ou e-mail" className="pl-9" type="search" />
        </div>
        <div className="flex gap-2">
          <Select name="status" defaultValue={status} className="sm:w-40" aria-label="Status">
            <option value="ativos">Ativos</option>
            <option value="inativos">Inativos</option>
            <option value="todos">Todos</option>
          </Select>
          <button type="submit" className={buttonVariants({ variant: "outline" })}>
            Filtrar
          </button>
        </div>
      </form>

      {error && <FormMessage state={{ error: "Não foi possível carregar os alunos." }} />}

      {students && students.length === 0 ? (
        <EmptyState
          icon={Users}
          title={q || status !== "ativos" ? "Nenhum aluno encontrado" : "Nenhum aluno cadastrado"}
          description={q ? "Tente outro termo de busca." : "Cadastre seu primeiro aluno para começar a prescrever treinos."}
          action={
            !q && (
              <Link href="/treinador/alunos/novo" className={buttonVariants()}>
                <Plus /> Novo aluno
              </Link>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-zinc-100">
            {students?.map((s) => {
              const activePlans = s.plans.filter((p) => p.is_active).length;
              return (
                <li key={s.id}>
                  <Link href={`/treinador/alunos/${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 sm:px-5">
                    <div
                      className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                        s.is_active ? "bg-brand-100 text-brand-800" : "bg-zinc-100 text-zinc-500"
                      }`}
                    >
                      {initials(s.full_name || s.email)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium">{s.full_name || s.email}</p>
                        {!s.is_active && <Badge>Inativo</Badge>}
                        {s.notes && <Badge tone="warning">Restrições</Badge>}
                      </div>
                      <p className="truncate text-sm text-zinc-500">{s.goal || s.email}</p>
                    </div>
                    <div className="hidden text-right text-sm sm:block">
                      {activePlans > 0 ? (
                        <span className="text-zinc-600">
                          {activePlans} ficha{activePlans > 1 ? "s" : ""} ativa{activePlans > 1 ? "s" : ""}
                        </span>
                      ) : (
                        <span className="text-amber-700">Sem ficha ativa</span>
                      )}
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-zinc-300" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
