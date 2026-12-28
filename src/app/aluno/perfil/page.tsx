import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Bell, ChevronRight, FileBarChart, LayoutDashboard, LogOut, Medal, Ruler, Target, TrendingUp } from "lucide-react";
import { requireAthlete } from "@/lib/dal";
import { signOut } from "@/app/auth/actions";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { ListSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Perfil" };

const LINKS = [
  { href: "/aluno/metas", label: "Metas", hint: "Frequência e cargas que você quer bater", icon: Target },
  { href: "/aluno/conquistas", label: "Conquistas", hint: "Sequências e recordes", icon: Medal },
  { href: "/aluno/relatorio", label: "Relatório do mês", hint: "Seu resumo para compartilhar", icon: FileBarChart },
  { href: "/aluno/cargas", label: "Minhas cargas", hint: "Evolução por exercício", icon: TrendingUp },
  { href: "/aluno/avaliacao", label: "Corpo e avaliações", hint: "Peso, medidas e fotos", icon: Ruler },
  { href: "/aluno/notificacoes", label: "Notificações", hint: "Avisos do seu treinador", icon: Bell },
] as const;

export default function ProfilePage() {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const { profile, isTrainer } = await requireAthlete();
  // Treinador em "Meus treinos": sem Corpo e avisos de aluno; atalho para o painel.
  const links = isTrainer ? LINKS.filter((l) => l.href !== "/aluno/avaliacao" && l.href !== "/aluno/notificacoes") : LINKS;
  const name = profile.full_name || profile.email;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <Avatar name={name} id={profile.id} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight">{name}</h1>
          <p className="truncate text-sm text-zinc-500">{isTrainer ? "Meus treinos · treinador" : profile.email}</p>
        </div>
      </div>

      <Card className="divide-y divide-zinc-100 overflow-hidden">
        {links.map(({ href, label, hint, icon: Icon }) => (
          <Link key={href} href={href} className="flex items-center gap-3 px-4 py-3.5 active:bg-zinc-50">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{label}</span>
              <span className="block truncate text-sm text-zinc-500">{hint}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-zinc-300" />
          </Link>
        ))}
      </Card>

      {isTrainer && (
        <Link
          href="/treinador"
          className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 font-medium text-white active:bg-brand-700"
        >
          <LayoutDashboard className="size-5" /> Voltar ao painel do treinador
        </Link>
      )}

      <form action={signOut}>
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-surface px-4 py-3 font-medium text-red-600 active:bg-zinc-50"
        >
          <LogOut className="size-5" /> Sair da conta
        </button>
      </form>
    </div>
  );
}
