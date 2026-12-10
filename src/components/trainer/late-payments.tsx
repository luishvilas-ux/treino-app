import "server-only";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { currentMonth, formatMoney, monthLabel, monthStart, paymentStatus, shiftMonth } from "@/lib/billing";

/** Mensalidades atrasadas (mês atual e anterior). */
export async function LatePayments() {
  const { supabase } = await requireTrainer();
  const months = [shiftMonth(currentMonth(), -1), currentMonth()];
  const [{ data: students }, { data: billing }, { data: payments }] = await Promise.all([
    supabase.from("profiles").select("id, full_name").eq("role", "student").eq("is_active", true),
    supabase.from("student_billing").select("student_id, monthly_fee, due_day").eq("active", true),
    supabase.from("payments").select("student_id, reference_month").in("reference_month", months.map(monthStart)),
  ]);
  if (!billing?.length) return null;

  const late = (students ?? []).flatMap((s) => {
    const b = billing.find((x) => x.student_id === s.id);
    if (!b) return [];
    return months
      .filter((m) => {
        const paid = payments?.some((p) => p.student_id === s.id && p.reference_month === monthStart(m));
        return paymentStatus({ hasBilling: true, paid: !!paid, month: m, dueDay: b.due_day }) === "late";
      })
      .map((m) => ({ id: s.id, name: s.full_name, month: m, fee: Number(b.monthly_fee) }));
  });
  if (!late.length) return null;

  // Uma linha por aluno, somando os meses em atraso.
  const byStudent = new Map<string, { id: string; name: string; months: string[]; total: number }>();
  for (const l of late) {
    const cur = byStudent.get(l.id) ?? { id: l.id, name: l.name, months: [], total: 0 };
    cur.months.push(l.month);
    cur.total += l.fee;
    byStudent.set(l.id, cur);
  }
  const rows = [...byStudent.values()].sort((a, b) => b.total - a.total);

  return (
    <Card className="mt-6 border-red-200">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          <Wallet className="size-5 text-red-600" /> Mensalidades atrasadas
        </CardTitle>
        <Link href="/treinador/financeiro" className="text-sm font-medium text-brand-700 hover:underline">
          Ver todas
        </Link>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        <ul className="divide-y divide-zinc-100">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/treinador/financeiro?mes=${r.months[0]}`} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 sm:px-5">
                <Avatar name={r.name} id={r.id} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.name}</span>
                  <span className="block truncate text-sm text-zinc-500">
                    {r.months.map((m) => monthLabel(m).split(" ")[0]).join(" e ")}
                  </span>
                </span>
                <Badge tone="danger" className="shrink-0">
                  {formatMoney(r.total)}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
