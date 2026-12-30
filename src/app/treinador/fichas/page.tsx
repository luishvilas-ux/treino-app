import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight, ClipboardList, ClipboardPaste, LayoutTemplate, Plus, Sparkles } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { deadlineLabel, formatDate, planDeadline, plural } from "@/lib/utils";

export const metadata: Metadata = { title: "Fichas" };

type Search = { aluno?: string; status?: string };

export default function PlansPage({ searchParams }: PageProps<"/treinador/fichas">) {
  return (
    <>
      <PageHeader
        title="Fichas de treino"
        actions={
          <>
            <Link href="/treinador/fichas?status=modelos" className={buttonVariants({ variant: "outline" })}>
              <LayoutTemplate /> Modelos
            </Link>
            <Link href="/treinador/fichas/importar" className={buttonVariants({ variant: "outline" })}>
              <ClipboardPaste /> Importar do Claude
            </Link>
            <Link href="/treinador/fichas/ia" className={buttonVariants({ variant: "outline" })}>
              <Sparkles /> Gerar com IA
            </Link>
            <Link href="/treinador/fichas/nova" className={buttonVariants()}>
              <Plus /> Nova ficha
            </Link>
          </>
        }
      />
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <PlansList searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </>
  );
}

async function PlansList({ searchParams }: { searchParams: Promise<Search> }) {
  const { aluno = "", status = "ativas" } = await searchParams;
  const { supabase, profile } = await requireTrainer();

  let query = supabase
    .from("workout_plans")
    .select(
      "id, name, is_active, is_template, start_date, end_date, updated_at, student:profiles!workout_plans_student_id_fkey(id, full_name), sessions:workout_sessions(id, name, exercises:session_exercises(id))",
    )
    .order("updated_at", { ascending: false });
  if (aluno && status !== "modelos") query = query.eq("student_id", aluno);
  query = query.eq("is_template", status === "modelos");
  if (status === "ativas") query = query.eq("is_active", true);
  if (status === "inativas") query = query.eq("is_active", false);

  const [{ data: plans }, { data: students }, { count: inactiveCount }] = await Promise.all([
    query,
    supabase.from("profiles").select("id, full_name").eq("role", "student").order("full_name"),
    status === "ativas"
      ? supabase.from("workout_plans").select("id", { count: "exact", head: true }).eq("is_template", false).eq("is_active", false)
      : Promise.resolve({ count: 0 }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      {!!inactiveCount && status === "ativas" && (
        <Link
          href={`/treinador/fichas?status=inativas${aluno ? `&aluno=${aluno}` : ""}`}
          className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          <ClipboardList className="size-4 shrink-0" />
          <span className="flex-1">
            {plural(inactiveCount, "ficha inativa", "fichas inativas")} aguardando revisão (as geradas pela IA ou importadas do Claude ficam aqui até você ativar).
          </span>
          <ChevronRight className="size-4" />
        </Link>
      )}

      <form className="flex flex-col gap-2 sm:flex-row">
        <Select name="aluno" defaultValue={aluno} aria-label="Aluno" className="sm:max-w-xs">
          <option value="">Todos os alunos</option>
          {students?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name}
            </option>
          ))}
        </Select>
        <div className="flex gap-2">
          <Select name="status" defaultValue={status} aria-label="Status" className="sm:w-40">
            <option value="ativas">Ativas</option>
            <option value="inativas">Inativas</option>
            <option value="todas">Todas</option>
            <option value="modelos">Fichas modelo</option>
          </Select>
          <button type="submit" className={buttonVariants({ variant: "outline" })}>
            Filtrar
          </button>
        </div>
      </form>

      {!plans?.length ? (
        <EmptyState
          icon={ClipboardList}
          title="Nenhuma ficha encontrada"
          description={
            status === "modelos"
              ? "Modelos são fichas sem aluno que você reaproveita. Crie uma em \"Nova ficha\" escolhendo \"Ficha modelo\", ou salve uma ficha existente como modelo pelo botão \"Duplicar\"."
              : aluno || status !== "ativas"
                ? "Ajuste os filtros acima."
                : "Crie a primeira ficha de treino para um aluno."
          }
          action={
            <Link
              href={status === "modelos" ? "/treinador/fichas/nova?aluno=modelo" : `/treinador/fichas/nova${aluno ? `?aluno=${aluno}` : ""}`}
              className={buttonVariants()}
            >
              <Plus /> {status === "modelos" ? "Nova ficha modelo" : "Nova ficha"}
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-zinc-100">
            {plans.map((p) => {
              const totalExercises = p.sessions.reduce((n, s) => n + s.exercises.length, 0);
              return (
                <li key={p.id}>
                  <Link href={`/treinador/fichas/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium">{p.name}</p>
                        {p.is_template ? (
                          <Badge tone="technique">Modelo</Badge>
                        ) : (
                          <Badge tone={p.is_active ? "success" : "neutral"}>{p.is_active ? "Ativa" : "Inativa"}</Badge>
                        )}
                        {(() => {
                          const d = p.is_active ? planDeadline(p.end_date) : null;
                          return d && d.status !== "ok" ? (
                            <Badge tone={d.status === "expired" ? "danger" : "warning"}>{deadlineLabel(d.days)}</Badge>
                          ) : null;
                        })()}
                      </div>
                      <p className="truncate text-sm text-zinc-500">
                        {p.student?.id === profile.id ? "Eu (meus treinos)" : (p.student?.full_name ?? "Ficha modelo")} · {plural(p.sessions.length, "sessão", "sessões")} ·{" "}
                        {plural(totalExercises, "exercício", "exercícios")}
                        {p.end_date && ` · até ${formatDate(p.end_date)}`}
                      </p>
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
