import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { buttonVariants } from "@/components/ui/button";
import { getSession } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { AcceptForm } from "./accept-form";

export const metadata: Metadata = { title: "Convite" };

export default async function InvitePage({ params }: PageProps<"/convite/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data: info } = await supabase.rpc("invitation_info", { p_token: token });
  const session = await getSession();
  const inv = info as { family: string; email: string; role: string; expired: boolean; used: boolean } | null;

  if (!inv) {
    return <AuthShell title="Convite inválido" description="Confira o link ou peça um novo convite ao administrador da família."><Link className={buttonVariants({ className: "w-full" })} href="/">Ir para o início</Link></AuthShell>;
  }
  if (inv.used || inv.expired) {
    return <AuthShell title="Convite indisponível" description={inv.used ? "Este convite já foi usado ou cancelado." : "Este convite expirou. Peça um novo ao administrador."}><Link className={buttonVariants({ className: "w-full" })} href="/">Ir para o início</Link></AuthShell>;
  }
  const next = `/convite/${token}`;
  return (
    <AuthShell title={`Convite: ${inv.family}`} description={`Você foi convidado(a) como ${inv.role === "admin" ? "administrador(a)" : "integrante"} da família.`}>
      {session ? (
        <AcceptForm token={token} email={session.email} invitedEmail={inv.email} />
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-zinc-600">Entre ou crie sua conta com o e-mail <b>{inv.email}</b> para aceitar.</p>
          <Link className={buttonVariants({ size: "lg" })} href={`/login?next=${encodeURIComponent(next)}`}>Entrar</Link>
          <Link className={buttonVariants({ size: "lg", variant: "outline" })} href={`/cadastro?next=${encodeURIComponent(next)}`}>Criar conta</Link>
        </div>
      )}
    </AuthShell>
  );
}
