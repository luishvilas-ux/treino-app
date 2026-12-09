import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionForm } from "@/components/ui/action-form";
import { ListSkeleton } from "@/components/ui/skeleton";
import { deleteExercise, setExerciseArchived, updateExercise } from "../actions";
import { ExerciseForm } from "../exercise-form";

export const metadata: Metadata = { title: "Editar exercício" };

export default function EditExercisePage({ params }: PageProps<"/treinador/exercicios/[id]">) {
  return (
    <div className="mx-auto max-w-2xl">
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <EditExercise params={params} />
      </Suspense>
    </div>
  );
}

async function EditExercise({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireTrainer();

  const [{ data: exercise }, { data: groupsData }, { count: usage }] = await Promise.all([
    supabase.from("exercises").select("*").eq("id", id).maybeSingle(),
    supabase.from("exercises").select("muscle_group"),
    supabase.from("session_exercises").select("id", { count: "exact", head: true }).eq("exercise_id", id),
  ]);
  if (!exercise) notFound();
  const groups = Array.from(new Set((groupsData ?? []).map((d) => d.muscle_group)));

  return (
    <>
      <PageHeader
        title="Editar exercício"
        description={
          <span className="flex flex-wrap items-center gap-2">
            {exercise.name}
            {exercise.is_archived && <Badge tone="warning">Arquivado</Badge>}
            {usage ? <Badge tone="info">Usado em {usage} prescriç{usage === 1 ? "ão" : "ões"}</Badge> : null}
          </span>
        }
        backHref="/treinador/exercicios"
        backLabel="Exercícios"
      />

      <ExerciseForm action={updateExercise.bind(null, id)} exercise={exercise} muscleGroups={groups} />

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Arquivar ou excluir</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 text-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-zinc-500">
              {exercise.is_archived
                ? "Restaurar faz o exercício voltar a aparecer na biblioteca."
                : "Arquivar esconde o exercício da biblioteca, mas mantém nas fichas e no histórico."}
            </p>
            <ActionForm action={setExerciseArchived.bind(null, id, !exercise.is_archived)} className="flex flex-wrap">
              <Button type="submit" variant="outline">
                {exercise.is_archived ? (
                  <>
                    <ArchiveRestore /> Restaurar
                  </>
                ) : (
                  <>
                    <Archive /> Arquivar
                  </>
                )}
              </Button>
            </ActionForm>
          </div>
          <div className="flex flex-col gap-3 border-t border-zinc-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-zinc-500">Excluir só é possível se o exercício não estiver em nenhuma ficha.</p>
            <ActionForm
              action={deleteExercise.bind(null, id)}
              confirm={`Excluir "${exercise.name}" definitivamente?`}
              className="flex flex-wrap"
            >
              <Button type="submit" variant="destructive-outline" disabled={Boolean(usage)}>
                <Trash2 /> Excluir
              </Button>
            </ActionForm>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
