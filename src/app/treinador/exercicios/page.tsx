import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { Archive, Dumbbell, Library, PlayCircle, Plus, Search } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { MUSCLE_GROUPS, cn, getYouTubeId } from "@/lib/utils";

export const metadata: Metadata = { title: "Exercícios" };

type Search = { q?: string; grupo?: string; arquivados?: string };

export default function ExercisesPage({ searchParams }: PageProps<"/treinador/exercicios">) {
  return (
    <>
      <PageHeader
        title="Biblioteca de exercícios"
        description="Cadastre uma vez e reutilize em todas as fichas."
        actions={
          <>
            <Link href="/treinador/exercicios/banco" className={buttonVariants({ variant: "outline" })}>
              <Library /> Banco de exercícios
            </Link>
            <Link href="/treinador/exercicios/novo" className={buttonVariants()}>
              <Plus /> Novo exercício
            </Link>
          </>
        }
      />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <ExerciseLibrary searchParams={searchParams as Promise<Search>} />
      </Suspense>
    </>
  );
}

function buildHref(current: Search, patch: Partial<Search>) {
  const params = new URLSearchParams();
  const merged = { ...current, ...patch };
  for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
  const qs = params.toString();
  return `/treinador/exercicios${qs ? `?${qs}` : ""}`;
}

async function ExerciseLibrary({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { q = "", grupo = "", arquivados } = sp;
  const showArchived = arquivados === "1";
  const { supabase } = await requireTrainer();

  const { data: all } = await supabase
    .from("exercises")
    .select("id, name, muscle_group, video_url, execution_tips, is_archived")
    .eq("is_archived", showArchived)
    .order("name");

  const exercises = all ?? [];
  // Grupos na ordem do corpo (Peito, Costas, Ombros...), os fora da lista no fim por ordem alfabética.
  const rank = (g: string) => {
    const i = (MUSCLE_GROUPS as readonly string[]).indexOf(g);
    return i === -1 ? MUSCLE_GROUPS.length : i;
  };
  const groups = Array.from(new Set(exercises.map((e) => e.muscle_group))).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "pt-BR"));
  const term = q.trim().toLocaleLowerCase("pt-BR");
  const filtered = exercises.filter(
    (e) =>
      (!grupo || e.muscle_group === grupo) &&
      (!term || e.name.toLocaleLowerCase("pt-BR").includes(term) || e.muscle_group.toLocaleLowerCase("pt-BR").includes(term)),
  );

  return (
    <div className="flex flex-col gap-4">
      <form className="flex gap-2" role="search">
        {grupo && <input type="hidden" name="grupo" value={grupo} />}
        {showArchived && <input type="hidden" name="arquivados" value="1" />}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input name="q" defaultValue={q} placeholder="Buscar exercício" className="pl-9" type="search" />
        </div>
        <button type="submit" className={buttonVariants({ variant: "outline" })}>
          Buscar
        </button>
      </form>

      {/* Filtro por grupo muscular */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip href={buildHref(sp, { grupo: undefined })} active={!grupo}>
          Todos ({exercises.length})
        </Chip>
        {groups.map((g) => (
          <Chip key={g} href={buildHref(sp, { grupo: g })} active={grupo === g}>
            {g}
          </Chip>
        ))}
        <Chip href={buildHref({}, { arquivados: showArchived ? undefined : "1" })} active={showArchived} className="sm:ml-auto">
          <Archive className="size-3.5" /> {showArchived ? "Ver ativos" : "Arquivados"}
        </Chip>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title={exercises.length === 0 && !showArchived ? "Sua biblioteca está vazia" : "Nenhum exercício encontrado"}
          description={
            exercises.length === 0 && !showArchived
              ? "Importe exercícios prontos do banco (com dicas de execução) ou cadastre os seus."
              : showArchived
                ? "Nenhum exercício arquivado com esses filtros."
                : "Tente outro termo ou grupo muscular."
          }
          action={
            exercises.length === 0 &&
            !showArchived && (
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/treinador/exercicios/banco" className={buttonVariants()}>
                  <Library /> Importar do banco
                </Link>
                <Link href="/treinador/exercicios/novo" className={buttonVariants({ variant: "outline" })}>
                  <Plus /> Novo exercício
                </Link>
              </div>
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          {groups
            .map((g) => ({
              g,
              items: filtered.filter((e) => e.muscle_group === g),
            }))
            .filter((sec) => sec.items.length > 0)
            .map(({ g, items }) => (
              <section key={g} aria-labelledby={`grupo-${g}`}>
                <h2 id={`grupo-${g}`} className="mb-2 flex items-baseline gap-2 text-sm font-semibold text-zinc-900">
                  {g}
                  <span className="text-xs font-normal text-zinc-500">{items.length}</span>
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((e) => {
                    const videoId = getYouTubeId(e.video_url);
                    return (
                      <Link key={e.id} href={`/treinador/exercicios/${e.id}`}>
                        <Card className="flex h-full gap-3 p-3 transition-colors hover:border-zinc-300">
                          <div className="relative flex aspect-video w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-100">
                            {videoId ? (
                              <>
                                <Image
                                  src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`}
                                  alt=""
                                  fill
                                  sizes="112px"
                                  className="object-cover"
                                />
                                <PlayCircle className="relative size-7 text-white drop-shadow" />
                              </>
                            ) : (
                              <Dumbbell className="size-6 text-zinc-300" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 font-medium leading-snug">{e.name}</p>
                            <div className="mt-1 flex flex-wrap gap-1">
                              <Badge>{e.muscle_group}</Badge>
                              {e.is_archived && <Badge tone="warning">Arquivado</Badge>}
                            </div>
                            {e.execution_tips && <p className="mt-1 line-clamp-1 text-xs text-zinc-500">{e.execution_tips}</p>}
                          </div>
                        </Card>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}

function Chip({ href, active, className, children }: { href: string; active: boolean; className?: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-sm whitespace-nowrap transition-colors",
        active ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-200 bg-surface text-zinc-700 hover:border-zinc-300",
        className,
      )}
    >
      {children}
    </Link>
  );
}
