import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Power, Trash2 } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionForm } from "@/components/ui/action-form";
import { ListSkeleton } from "@/components/ui/skeleton";
import { deleteStudent, setStudentActive, updateStudent } from "../../actions";
import { StudentForm } from "../../student-form";

export const metadata: Metadata = { title: "Editar aluno" };

export default function EditStudentPage({ params }: PageProps<"/treinador/alunos/[id]/editar">) {
  return (
    <div className="mx-auto max-w-2xl">
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <EditStudent params={params} />
      </Suspense>
    </div>
  );
}

async function EditStudent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireTrainer();
  const { data: student } = await supabase.from("profiles").select("*").eq("id", id).eq("role", "student").maybeSingle();
  if (!student) notFound();

  return (
    <>
      <PageHeader title="Editar aluno" description={student.full_name} backHref={`/treinador/alunos/${id}`} backLabel="Aluno" />

      <StudentForm action={updateStudent.bind(null, id)} student={student} submitLabel="Salvar alterações" />

      <Card className="mt-8 border-red-200">
        <CardHeader>
          <CardTitle>Acesso do aluno</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 text-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">{student.is_active ? "Desativar aluno" : "Reativar aluno"}</p>
              <p className="text-zinc-500">
                {student.is_active
                  ? "O aluno deixa de ver as fichas e não registra treinos. O histórico é mantido."
                  : "O aluno volta a ver as fichas ativas."}
              </p>
            </div>
            <ActionForm action={setStudentActive.bind(null, id, !student.is_active)} className="flex flex-wrap">
              <Button type="submit" variant="outline">
                <Power /> {student.is_active ? "Desativar" : "Reativar"}
              </Button>
            </ActionForm>
          </div>

          <div className="flex flex-col gap-3 border-t border-zinc-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium text-red-700">Excluir aluno</p>
              <p className="text-zinc-500">Apaga a conta, as fichas e todo o histórico de treinos. Não pode ser desfeito.</p>
            </div>
            <ActionForm
              action={deleteStudent.bind(null, id)}
              confirm={`Excluir ${student.full_name} e todo o histórico? Esta ação não pode ser desfeita.`}
              className="flex flex-wrap"
            >
              <Button type="submit" variant="destructive">
                <Trash2 /> Excluir
              </Button>
            </ActionForm>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
