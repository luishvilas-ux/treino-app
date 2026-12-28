"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleUser, Dumbbell, History, Ruler, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/aluno", label: "Treinos", icon: Dumbbell, exact: true },
  { href: "/aluno/feed", label: "Feed", icon: Users },
  { href: "/aluno/avaliacao", label: "Corpo", icon: Ruler },
  { href: "/aluno/historico", label: "Histórico", icon: History },
  { href: "/aluno/perfil", label: "Perfil", icon: CircleUser },
] as const;

// Páginas que abrem pelo Perfil continuam com "Perfil" destacado.
const PROFILE_PAGES = ["/aluno/perfil", "/aluno/metas", "/aluno/cargas", "/aluno/conquistas", "/aluno/relatorio", "/aluno/notificacoes"];

// Treinador em "Meus treinos": sem "Corpo" (avaliações são do aluno).
const TRAINER_ITEMS = ITEMS.filter((i) => i.href !== "/aluno/avaliacao");

function NavList({ pathname, trainerMode = false }: { pathname: string | null; trainerMode?: boolean }) {
  const items = trainerMode ? TRAINER_ITEMS : ITEMS;
  return (
    <ul className={cn("mx-auto grid max-w-lg", trainerMode ? "grid-cols-4" : "grid-cols-5")}>
      {items.map((item) => {
        const active =
          pathname !== null &&
          ("exact" in item && item.exact
            ? pathname === item.href || pathname.startsWith("/aluno/treino/")
            : item.href === "/aluno/perfil"
              ? PROFILE_PAGES.some((p) => pathname.startsWith(p))
              : pathname.startsWith(item.href));
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center gap-1 py-2.5 text-xs font-medium",
                active ? "text-brand-700" : "text-zinc-500",
              )}
            >
              <Icon className="size-6" strokeWidth={active ? 2.4 : 2} />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Barra inferior do aluno. Some durante o registro do treino (que tem a própria barra). */
export function StudentNav({ trainerMode = false }: { trainerMode?: boolean }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/aluno/registro/")) return null;
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 print:hidden border-t border-zinc-200 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      aria-label="Menu principal"
    >
      <NavList pathname={pathname} trainerMode={trainerMode} />
    </nav>
  );
}

export function StudentNavStatic() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 print:hidden border-t border-zinc-200 bg-surface/95 pb-[env(safe-area-inset-bottom)]">
      <NavList pathname={null} />
    </nav>
  );
}
