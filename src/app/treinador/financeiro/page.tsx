import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, Wallet } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { currentMonth, formatMoney, monthLabel, monthStart, paymentStatus, shiftMonth } from "@/lib/billing";
import { BillingRow, type BillingRowData } from "./billing-row";

export const metadata: Metadata = { title: "Mensalidades" };

export default function BillingPage({ searchParams }: PageProps<"/treinador/financeiro">) {
  return (
    <>
      <PageHeader title="Mensalidades" description="Controle de quem pagou. O app não cobra ninguém: é só para você se organizar." />
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <Content searchParams={searchParams as Promise<{ mes?: string }>} />
      </Suspense>
    </>
  );
}

const ORDER = { late: 0, open: 1, none: 2, paid: 3 } as const;

async function Content({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const { supabase } = await requireTrainer();
  const month = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : currentMonth();

  const [{ data: students }, { data: billing }, { data: payments }] = await Promise.all([
    supabase.from("profiles").select("id, full_name").eq("role", "student").eq("is_active", true).order("full_name"),
    supabase.from("student_billing").select("student_id, monthly_fee, due_day, active"),
    supabase.from("payments").select("student_id, amount, paid_on").eq("reference_month", monthStart(month)),
  ]);

  if (!students?.length) {
    return <EmptyState icon={Wallet} title="Nenhum aluno ativo" description="Cadastre alunos para controlar as mensalidades." />;
  }

  const rows: BillingRowData[] = students
    .map((s) => {
      const b = billing?.find((x) => x.student_id === s.id && x.active);
      const p = payments?.find((x) => x.student_id === s.id);
      return {
        studentId: s.id,
        name: s.full_name,
        fee: b ? Number(b.monthly_fee) : null,
        dueDay: b?.due_day ?? null,
        status: paymentStatus({ hasBilling: !!b, paid: !!p, month, dueDay: b?.due_day ?? 28 }),
        paidOn: p?.paid_on ?? null,
        paidAmount: p ? Number(p.amount) : null,
      };
    })
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name));

  const received = rows.reduce((n, r) => n + (r.status === "paid" ? (r.paidAmount ?? 0) : 0), 0);
  const pending = rows.reduce((n, r) => n + (r.status === "late" || r.status === "open" ? (r.fee ?? 0) : 0), 0);
  const late = rows.filter((r) => r.status === "late").length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/treinador/financeiro?mes=${shiftMonth(month, -1)}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ChevronLeft /> Anterior
        </Link>
        <p className="font-semibold">{monthLabel(month).replace(/^./, (c) => c.toUpperCase())}</p>
        <Link href={`/treinador/financeiro?mes=${shiftMonth(month, 1)}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          Próximo <ChevronRight />
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3">
          <p className="text-xs text-zinc-500">Recebido</p>
          <p className="text-lg font-bold text-brand-700 tabular-nums">{formatMoney(received)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-zinc-500">A receber</p>
          <p className="text-lg font-bold tabular-nums">{formatMoney(pending)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-zinc-500">Atrasados</p>
          <p className={`text-lg font-bold tabular-nums ${late ? "text-red-600" : ""}`}>{late}</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <ul className="divide-y divide-zinc-100">
          {rows.map((r) => (
            <BillingRow key={r.studentId} row={r} month={month} />
          ))}
        </ul>
      </Card>
    </div>
  );
}
