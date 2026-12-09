import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { createStudent } from "../actions";
import { StudentForm } from "../student-form";

export const metadata: Metadata = { title: "Novo aluno" };

export default function NewStudentPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Novo aluno"
        description="O aluno entra no app com o e-mail e a senha definidos aqui."
        backHref="/treinador/alunos"
        backLabel="Alunos"
      />
      <StudentForm action={createStudent} submitLabel="Cadastrar aluno" />
    </div>
  );
}
