"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, Dumbbell, LayoutDashboard, MessageSquareHeart, Users, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

export const TRAINER_NAV = [
  { href: "/treinador", label: "Início", icon: LayoutDashboard, exact: true },
  { href: "/treinador/alunos", label: "Alunos", icon: Users },
  { href: "/treinador/fichas", label: "Fichas", icon: ClipboardList },
  { href: "/treinador/feedbacks", label: "Feedbacks", icon: MessageSquareHeart },
  { href: "/treinador/exercicios", label: "Exercícios", icon: Dumbbell },
  { href: "/treinador/financeiro", label: "Mensalidades", short: "Finanças", icon: Wallet },
] as const;

type Variant = "sidebar" | "bottom";

function isActive(pathname: string | null, href: string, exact?: boolean) {
  if (!pathname) return false;
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ variant, pathname }: { variant: Variant; pathname: string | null }) {
  return (
    <ul className={variant === "sidebar" ? "flex flex-col gap-1" : "grid grid-cols-6"}>
      {TRAINER_NAV.map((item) => {
        const active = isActive(pathname, item.href, "exact" in item ? item.exact : false);
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={
                variant === "sidebar"
                  ? cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active ? "bg-brand-50 text-brand-700" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
                    )
                  : cn(
                      "flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium sm:text-[11px]",
                      active ? "text-brand-700" : "text-zinc-500",
                    )
              }
            >
              <Icon className={variant === "sidebar" ? "size-5" : "size-6"} strokeWidth={active ? 2.4 : 2} />
              {variant === "bottom" && "short" in item ? item.short : item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Menu com o item atual destacado. */
export function TrainerNav({ variant }: { variant: Variant }) {
  const pathname = usePathname();
  return <NavList variant={variant} pathname={pathname} />;
}

/** Mesmo menu, sem destaque (usado como fallback durante o carregamento). */
export function TrainerNavStatic({ variant }: { variant: Variant }) {
  return <NavList variant={variant} pathname={null} />;
}
