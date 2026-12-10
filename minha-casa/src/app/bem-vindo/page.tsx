import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { requireUser } from "@/lib/dal";
import { CreateFamilyForm } from "./create-family-form";

export const metadata: Metadata = { title: "Boas-vindas" };

export default async function WelcomePage() {
  const { supabase, userId, profile } = await requireUser();
  const { count } = await supabase.from("family_members").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("active", true);
  if (count) redirect("/");
  return (
    <AuthShell title="Bem-vindo(a)!" description="Crie a família para começar. Depois você convida os demais integrantes.">
      <CreateFamilyForm defaultName={profile?.full_name ?? ""} />
      <p className="mt-4 text-center text-xs text-zinc-500">
        Recebeu um convite? Abra o link do convite enquanto estiver logado(a) com o e-mail convidado.
      </p>
    </AuthShell>
  );
}
