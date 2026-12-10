import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAthlete } from "@/lib/dal";
import { getMonthlyReport } from "@/lib/progress/data";
import { MonthlyReportView, parseMonth } from "@/components/progress/monthly-report";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { todayBR } from "@/lib/utils";

export const metadata: Metadata = { title: "Relatório do mês" };

export default function StudentReportPage({ searchParams }: PageProps<"/aluno/relatorio">) {
  return (
    <div>
      <div className="print:hidden">
        <PageHeader backHref="/aluno/conquistas" backLabel="Conquistas" title="Relatório do mês" />
      </div>
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Report({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { profile, supabase } = await requireAthlete();
  const currentMonth = todayBR().slice(0, 7);
  const month = parseMonth((await searchParams).mes, currentMonth);
  const report = await getMonthlyReport(supabase, profile.id, month);
  return (
    <MonthlyReportView
      report={report}
      month={month}
      currentMonth={currentMonth}
      basePath="/aluno/relatorio"
      studentName={profile.full_name || "Aluno"}
      shareLabel="Compartilhar no WhatsApp"
    />
  );
}
