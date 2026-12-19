"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  ClipboardList,
  Dumbbell,
  LayoutDashboard,
  Menu,
  PersonStanding,
  MessageSquareHeart,
  MessagesSquare,
  Quote,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; short?: string; icon: LucideIcon; exact?: boolean };

/** Menu do treinador, em grupos. */
export const TRAINER_GROUPS: { title?: string; items: Item[] }[] = [
  {
    items: [
      { href: "/treinador", label: "Início", icon: LayoutDashboard, exact: true },
      { href: "/treinador/notificacoes", label: "Notificações", icon: Bell },
      { href: "/aluno", label: "Meus treinos", icon: PersonStanding },
      { href: "/aluno/feed", label: "Feed da turma", icon: MessagesSquare },
    ],
  },
  {
    title: "Alunos",
    items: [
      { href: "/treinador/alunos", label: "Alunos", icon: Users },
      { href: "/treinador/feedbacks", label: "Feedbacks", icon: MessageSquareHeart },
    ],
  },
  {
    title: "Treinos",
    items: [
      { href: "/treinador/fichas", label: "Fichas", icon: ClipboardList },
      { href: "/treinador/exercicios", label: "Exercícios", icon: Dumbbell },
      { href: "/treinador/frases", label: "Frases motivacionais", icon: Quote },
    ],
  },
  {
    title: "Gestão",
    items: [
      { href: "/treinador/painel", label: "Painel do mês", icon: BarChart3 },
      { href: "/treinador/financeiro", label: "Mensalidades", icon: Wallet },
    ],
  },
];

const ALL = TRAINER_GROUPS.flatMap((g) => g.items);
const byHref = (href: string) => ALL.find((i) => i.href === href)!;

/** Os 4 atalhos fixos da barra de baixo no celular (o resto fica em "Mais"). */
const BOTTOM = ["/treinador", "/treinador/alunos", "/treinador/fichas", "/treinador/feedbacks"].map(byHref);

function isActive(pathname: string | null, item: Item) {
  if (!pathname) return false;
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

type Variant = "sidebar" | "bottom";

function SidebarList({ pathname, badge }: { pathname: string | null; badge?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      {TRAINER_GROUPS.map((g, gi) => (
        <div key={gi}>
          {g.title && <p className="mb-1 px-3 text-xs font-semibold tracking-wide text-zinc-400 uppercase">{g.title}</p>}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((item) => {
              const active = isActive(pathname, item);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active ? "bg-brand-50 text-brand-700" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
                    )}
                  >
                    <span className="relative [&>span]:-top-1.5 [&>span]:-right-2.5">
                      <Icon className="size-5" strokeWidth={active ? 2.4 : 2} />
                      {item.href === "/treinador/notificacoes" && badge}
                    </span>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function BottomBar({ pathname, badge }: { pathname: string | null; badge?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  // Fecha o "Mais" ao trocar de página.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const moreActive = !BOTTOM.some((i) => isActive(pathname, i)) && ALL.some((i) => isActive(pathname, i));
  const tab = (active: boolean) =>
    cn("flex w-full flex-col items-center gap-1 py-2.5 text-[11px] font-medium", active ? "text-brand-700" : "text-zinc-500");

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Mais opções">
          <button type="button" aria-label="Fechar" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-2xl bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-semibold">Menu</p>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Fechar">
                <X className="size-5" />
              </button>
            </div>
            <SidebarList pathname={pathname} badge={badge} />
          </div>
        </div>
      )}
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {BOTTOM.map((item) => {
          const active = isActive(pathname, item);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link href={item.href} aria-current={active ? "page" : undefined} className={tab(active)}>
                <Icon className="size-6" strokeWidth={active ? 2.4 : 2} />
                {item.short ?? item.label}
              </Link>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={() => setOpen(true)} className={tab(moreActive)} aria-haspopup="dialog" aria-expanded={open}>
            <span className="relative [&>span]:-top-1.5 [&>span]:-right-2.5">
              <Menu className="size-6" strokeWidth={moreActive ? 2.4 : 2} />
              {badge}
            </span>
            Mais
          </button>
        </li>
      </ul>
    </>
  );
}

/** Menu com o item atual destacado. `badge` é a bolinha de avisos não lidos. */
export function TrainerNav({ variant, badge }: { variant: Variant; badge?: React.ReactNode }) {
  const pathname = usePathname();
  return variant === "sidebar" ? <SidebarList pathname={pathname} badge={badge} /> : <BottomBar pathname={pathname} badge={badge} />;
}

/** Mesmo menu, sem destaque (usado como fallback durante o carregamento). */
export function TrainerNavStatic({ variant }: { variant: Variant }) {
  return variant === "sidebar" ? <SidebarList pathname={null} /> : <BottomBar pathname={null} />;
}
