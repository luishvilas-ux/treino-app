import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { getMonthlyReport } from "@/lib/progress/data";
import { MonthlyReportView, parseMonth } from "@/components/progress/monthly-report";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { todayBR } from "@/lib/utils";

export const metadata: Metadata = { title: "Relatório mensal" };

export default function TrainerReportPage({ params, searchParams }: PageProps<"/treinador/alunos/[id]/relatorio">) {
  return (
    <div className="mx-auto max-w-2xl">
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Report params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Report({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const { supabase } = await requireTrainer();
  const { data: student } = await supabase.from("profiles").select("id, full_name, email, phone").eq("id", id).maybeSingle();
  if (!student) notFound();
  const currentMonth = todayBR().slice(0, 7);
  const month = parseMonth((await searchParams).mes, currentMonth);
  const report = await getMonthlyReport(supabase, id, month);
  const name = student.full_name || student.email;
  return (
    <>
      <div className="print:hidden">
        <PageHeader backHref={`/treinador/alunos/${id}`} backLabel={name} title="Relatório mensal" />
      </div>
      <MonthlyReportView
        report={report}
        month={month}
        currentMonth={currentMonth}
        basePath={`/treinador/alunos/${id}/relatorio`}
        studentName={name}
        phone={student.phone}
        shareLabel="Enviar ao aluno no WhatsApp"
      />
    </>
  );
}
