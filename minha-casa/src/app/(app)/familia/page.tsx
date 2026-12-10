import type { Metadata } from "next";
import { Mail, UserMinus, LogOut } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { InviteDialog, DependentForm, MemberDialog } from "@/components/family/family-forms";
import { deactivateMember, revokeInvitation, leaveFamily } from "@/app/family/actions";
import { formatDate, formatDateTime } from "@/lib/dates";
import type { Member } from "@/lib/types";

export const metadata: Metadata = { title: "Família" };

const TABLE_LABEL: Record<string, string> = {
  transactions: "Lançamento", accounts: "Conta", transfers: "Transferência", family_members: "Integrante",
  families: "Família", recurrences: "Recorrência", invoice_payments: "Pagamento de fatura", credit_cards: "Cartão",
  budgets: "Orçamento", family_settings: "Configurações", categories: "Categoria",
  vehicles: "Veículo", fuel_logs: "Abastecimento", vehicle_maintenances: "Manutenção do veículo",
  maintenance_plans: "Plano preventivo", vehicle_expenses: "Despesa do veículo",
};
const ACTION_LABEL: Record<string, string> = { INSERT: "criou", UPDATE: "alterou", DELETE: "excluiu" };

export default async function FamilyPage() {
  const { supabase, family, member: me, isAdmin } = await requireFamily();
  const [{ data: members }, { data: invites }, { data: logs }] = await Promise.all([
    supabase.from("family_members").select("*").eq("family_id", family.id).eq("active", true).order("created_at"),
    isAdmin ? supabase.from("family_invitations").select("id, email, role, expires_at, created_at").eq("family_id", family.id).is("accepted_at", null).is("revoked_at", null).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    isAdmin ? supabase.from("audit_logs").select("id, table_name, action, user_id, created_at, new_data, old_data").eq("family_id", family.id).order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
  ]);
  const list = (members ?? []) as Member[];
  const who = (uid: string | null) => list.find((m) => m.user_id === uid)?.display_name ?? "Alguém";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Família" description={family.name} actions={isAdmin ? <InviteDialog /> : undefined} />

      <Card>
        <CardHeader><CardTitle>Integrantes</CardTitle></CardHeader>
        <CardContent className="py-2">
          <ul className="divide-y divide-zinc-100">
            {list.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <Avatar name={m.display_name} id={m.id} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{m.display_name}{m.id === me.id && <span className="text-zinc-500"> (você)</span>}</p>
                  <p className="text-xs text-zinc-500">{m.user_id ? (m.role === "admin" ? "Administrador familiar" : "Integrante familiar") : "Sem login (dependente)"}</p>
                </div>
                {m.role === "admin" && <Badge tone="info">Admin</Badge>}
                {isAdmin && <MemberDialog member={m} isSelf={m.id === me.id} />}
                {isAdmin && m.id !== me.id && (
                  <ActionForm action={deactivateMember} confirm={`Remover ${m.display_name} da família? O histórico de lançamentos é preservado.`}>
                    <input type="hidden" name="id" value={m.id} />
                    <SubmitButton variant="ghost" size="icon-sm"><UserMinus /></SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
          {isAdmin && <div className="border-t border-zinc-100 pt-3 pb-2"><DependentForm /></div>}
        </CardContent>
      </Card>

      {isAdmin && (invites ?? []).length > 0 && (
        <Card>
          <CardHeader><CardTitle>Convites pendentes</CardTitle></CardHeader>
          <CardContent className="py-2">
            <ul className="divide-y divide-zinc-100">
              {(invites ?? []).map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-2 text-sm">
                  <Mail className="size-4 text-zinc-400" />
                  <span className="flex-1 truncate">{i.email} · {i.role === "admin" ? "administrador" : "integrante"} · expira {formatDate(String(i.expires_at).slice(0, 10))}</span>
                  <ActionForm action={revokeInvitation} confirm="Cancelar este convite?">
                    <input type="hidden" name="id" value={i.id} />
                    <SubmitButton variant="ghost" size="sm">Cancelar</SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {isAdmin && (
        <Card>
          <CardHeader><CardTitle>Registro de alterações</CardTitle></CardHeader>
          <CardContent className="py-2">
            {(logs ?? []).length === 0 ? <p className="py-2 text-sm text-zinc-500">Nenhuma alteração registrada.</p> : (
              <ul className="divide-y divide-zinc-100 text-sm">
                {(logs ?? []).map((l) => {
                  const data = (l.new_data ?? l.old_data) as Record<string, unknown> | null;
                  const label = (data?.description ?? data?.name ?? data?.display_name ?? data?.nickname ?? data?.label ?? "") as string;
                  return (
                    <li key={l.id} className="flex justify-between gap-2 py-2">
                      <span className="min-w-0 truncate"><b>{who(l.user_id)}</b> {ACTION_LABEL[l.action]} {TABLE_LABEL[l.table_name] ?? l.table_name}{label ? `: ${label}` : ""}</span>
                      <span className="shrink-0 text-xs text-zinc-500">{formatDateTime(l.created_at)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Sair da família</CardTitle></CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-zinc-600">Você perde o acesso aos dados desta família. Os registros que você criou permanecem para os demais.</p>
          <ActionForm action={leaveFamily} confirm="Tem certeza de que quer sair desta família?">
            <SubmitButton variant="destructive-outline" pendingText="Saindo..."><LogOut />Sair da família</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
