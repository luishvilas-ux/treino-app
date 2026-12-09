import { Suspense } from "react";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { createExercise } from "../actions";
import { ExerciseForm } from "../exercise-form";

export const metadata: Metadata = { title: "Novo exercício" };

export default function NewExercisePage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Novo exercício" backHref="/treinador/exercicios" backLabel="Exercícios" />
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <NewExerciseForm />
      </Suspense>
    </div>
  );
}

async function NewExerciseForm() {
  const { supabase } = await requireTrainer();
  const { data } = await supabase.from("exercises").select("muscle_group");
  const groups = Array.from(new Set((data ?? []).map((d) => d.muscle_group)));
  return <ExerciseForm action={createExercise} muscleGroups={groups} />;
}
