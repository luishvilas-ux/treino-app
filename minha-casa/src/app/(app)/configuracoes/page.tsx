import type { Metadata } from "next";
import { Archive, ArchiveRestore, Download, LogOut } from "lucide-react";
import { requireFamily } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { ThemeSwitcher, HideValuesButton } from "@/components/layout/ui-prefs";
import { signOutEverywhere } from "@/app/auth/actions";
import { toggleCategory } from "./actions";
import { AddCategoryForm } from "./category-forms";
import { FamilyNameForm, AlertsForm } from "./settings-forms";
import type { Category } from "@/lib/types";

export const metadata: Metadata = { title: "Configurações" };

export default async function SettingsPage() {
  const { supabase, family, isAdmin, email } = await requireFamily();
  const [{ data: cats }, { data: settings }] = await Promise.all([
    supabase.from("categories").select("*").eq("family_id", family.id).order("kind").order("name"),
    supabase.from("family_settings").select("*").eq("family_id", family.id).maybeSingle(),
  ]);
  const categories = (cats ?? []) as Category[];
  const parents = categories.filter((c) => !c.parent_id);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Configurações" />

      <Card>
        <CardHeader><CardTitle>Aparência e privacidade</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm">Tema</span><ThemeSwitcher /></div>
          <div className="flex items-center justify-between gap-3"><span className="text-sm">Ocultar valores financeiros (toque no olho)</span><HideValuesButton /></div>
          <p className="text-xs text-zinc-500">Moeda: Real (BRL) · Datas: DD/MM/AAAA · Fuso horário: America/Sao_Paulo</p>
        </CardContent>
      </Card>

      {isAdmin && (
        <Card>
          <CardHeader><CardTitle>Família</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-6">
            <FamilyNameForm name={family.name} />
            <div>
              <p className="mb-2 text-sm font-medium">Antecedência dos alertas (central de notificações)</p>
              <AlertsForm days={(settings?.alert_days ?? {}) as Record<string, number>} />
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Categorias e subcategorias</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <AddCategoryForm parents={parents.filter((p) => !p.archived)} />
          {(["expense", "income"] as const).map((kind) => (
            <div key={kind}>
              <p className="mb-2 text-sm font-semibold">{kind === "expense" ? "Despesas" : "Receitas"}</p>
              <ul className="grid gap-x-6 sm:grid-cols-2">
                {parents.filter((p) => p.kind === kind).map((p) => {
                  const subs = categories.filter((c) => c.parent_id === p.id);
                  return (
                    <li key={p.id} className="border-b border-zinc-100 py-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span className={p.archived ? "text-zinc-400 line-through" : "font-medium"}>{p.name}</span>
                        {isAdmin && (
                          <ActionForm action={toggleCategory}>
                            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="archived" value={p.archived ? "0" : "1"} />
                            <SubmitButton variant="ghost" size="icon-sm">{p.archived ? <ArchiveRestore /> : <Archive />}</SubmitButton>
                          </ActionForm>
                        )}
                      </div>
                      {subs.length > 0 && <p className="text-xs text-zinc-500">{subs.map((s) => s.name).join(" · ")}</p>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <p className="text-xs text-zinc-500">Categorias arquivadas deixam de aparecer nos formulários, mas o histórico é preservado.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Seus dados (LGPD) e segurança</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4 text-sm">
          <p>Conta: <b>{email}</b></p>
          <div className="flex flex-wrap gap-2">
            <a href="/configuracoes/exportar" className={buttonVariants({ variant: "outline", size: "sm" })}><Download />Exportar dados da família (JSON)</a>
            <a href="/esqueci-senha" className={buttonVariants({ variant: "outline", size: "sm" })}>Alterar senha</a>
            <form action={signOutEverywhere}><button className={buttonVariants({ variant: "outline", size: "sm" })}><LogOut />Sair de todos os aparelhos</button></form>
          </div>
          <p className="text-xs text-zinc-500">A exportação contém os registros que você tem permissão de ver. Para excluir a conta e os dados, um administrador pode excluir a família (procedimento no README).</p>
        </CardContent>
      </Card>
    </div>
  );
}
