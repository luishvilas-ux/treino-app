import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Check, X } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/dates";
import type { Notification } from "@/lib/types";
import { markRead, dismiss } from "./actions";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notificações" };

const TYPE_LABEL: Record<string, string> = {
  bill_due: "Conta a vencer", bill_overdue: "Conta vencida", income_overdue: "Receita atrasada", invoice_due: "Fatura",
  vehicle_maintenance: "Manutenção", vehicle_document: "Veículo", event: "Compromisso", task_overdue: "Tarefa",
  budget: "Orçamento", warranty: "Garantia", document: "Documento", goal: "Meta", home_maintenance: "Casa", system: "Sistema",
};

export default async function NotificationsPage() {
  const { supabase, family } = await requireFamily();
  await supabase.rpc("refresh_notifications", { p_family: family.id });
  const { data } = await supabase.from("notifications").select("*").eq("family_id", family.id).is("dismissed_at", null)
    .order("read_at", { ascending: true, nullsFirst: true }).order("created_at", { ascending: false }).limit(200);
  const list = (data ?? []) as Notification[];
  const unread = list.filter((n) => !n.read_at).length;

  return (
    <div>
      <PageHeader title="Notificações" description="Alertas internos gerados a partir dos dados da família. Notificações push ainda não estão ativas."
        actions={unread > 0 && <ActionForm action={markRead}><SubmitButton variant="outline" size="sm"><Check />Marcar todas como lidas</SubmitButton></ActionForm>} />
      {list.length === 0 ? <EmptyState icon={Bell} title="Tudo em dia" description="Nenhum alerta no momento." /> : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-surface">
          {list.map((n) => (
            <li key={n.id} className={cn("flex items-start gap-3 px-4 py-3", !n.read_at && "bg-brand-50/50")}>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : n.severity === "danger" ? "bg-red-600" : n.severity === "warning" ? "bg-amber-500" : "bg-sky-500")} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={n.severity === "danger" ? "danger" : n.severity === "warning" ? "warning" : "info"}>{TYPE_LABEL[n.type] ?? n.type}</Badge>
                  <span className="text-xs text-zinc-500">{formatDateTime(n.created_at)}</span>
                </div>
                {n.link ? <Link href={n.link} className="mt-1 block font-medium hover:underline">{n.title}</Link> : <p className="mt-1 font-medium">{n.title}</p>}
                {n.body && <p className="text-sm text-zinc-600">{n.body}</p>}
              </div>
              <div className="flex">
                {!n.read_at && <ActionForm action={markRead}><input type="hidden" name="id" value={n.id} /><SubmitButton variant="ghost" size="icon-sm"><Check /></SubmitButton></ActionForm>}
                <ActionForm action={dismiss}><input type="hidden" name="id" value={n.id} /><SubmitButton variant="ghost" size="icon-sm"><X /></SubmitButton></ActionForm>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
