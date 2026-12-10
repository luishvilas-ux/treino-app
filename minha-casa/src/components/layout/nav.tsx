"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, House, ArrowLeftRight, Wallet } from "lucide-react";
import { useState } from "react";
import { NAV_GROUPS, type NavItem } from "./nav-items";
import { cn } from "@/lib/utils";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

function NavLink({ item, pathname, badge, onClick }: { item: NavItem; pathname: string; badge?: number; onClick?: () => void }) {
  const active = isActive(pathname, item.href);
  if (item.phase) {
    return (
      <span className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400" title={`Previsto para a Fase ${item.phase}`}>
        <item.icon className="size-4.5" />
        <span className="flex-1">{item.label}</span>
        <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">Fase {item.phase}</span>
      </span>
    );
  }
  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900",
        active && "bg-brand-50 text-brand-700 hover:bg-brand-50 hover:text-brand-700",
      )}
    >
      <item.icon className="size-4.5" />
      <span className="flex-1">{item.label}</span>
      {badge ? (
        <span className="min-w-5 rounded-full bg-red-600 px-1.5 text-center text-xs font-semibold text-white">{badge > 99 ? "99+" : badge}</span>
      ) : null}
    </Link>
  );
}

export function SidebarNav({ unread, allowed }: { unread: number; allowed: Record<string, boolean> }) {
  const pathname = usePathname();
  return (
    <div className="flex flex-col gap-5">
      {NAV_GROUPS.map((g) => {
        const items = g.items.filter((i) => !i.module || allowed[i.module] !== false);
        if (!items.length) return null;
        return (
          <div key={g.title}>
            <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-zinc-400 uppercase">{g.title}</p>
            <div className="flex flex-col gap-0.5">
              {items.map((i) => (
                <NavLink key={i.href} item={i} pathname={pathname} badge={i.href === "/notificacoes" ? unread : undefined} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Barra inferior (celular): 4 atalhos + "Mais" (abre o menu completo). */
export function BottomNav({ unread, allowed, quickAdd }: { unread: number; allowed: Record<string, boolean>; quickAdd: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const tabs = [
    { href: "/", label: "Início", icon: House },
    { href: "/financeiro/lancamentos", label: "Lançamentos", icon: ArrowLeftRight },
  ];
  const tabs2 = [{ href: "/financeiro/contas", label: "Contas", icon: Wallet }];
  const Tab = ({ t }: { t: (typeof tabs)[number] }) => (
    <Link href={t.href} aria-current={isActive(pathname, t.href) ? "page" : undefined}
      className={cn("flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-zinc-500", isActive(pathname, t.href) && "text-brand-700")}>
      <t.icon className="size-5" />
      {t.label}
    </Link>
  );
  return (
    <>
      <nav aria-label="Menu inferior" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-surface/95 backdrop-blur md:hidden no-print">
        <div className="mx-auto flex max-w-lg items-stretch">
          {tabs.map((t) => <Tab key={t.href} t={t} />)}
          <div className="flex flex-1 items-center justify-center">{quickAdd}</div>
          {tabs2.map((t) => <Tab key={t.href} t={t} />)}
          <button type="button" onClick={() => setOpen(true)} className="relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-zinc-500">
            <Menu className="size-5" />
            Mais
            {unread > 0 && <span className="absolute top-1.5 right-1/2 -mr-4 size-2 rounded-full bg-red-600" />}
          </button>
        </div>
      </nav>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-black/45" aria-label="Fechar menu" onClick={() => setOpen(false)} />
          <div className="pb-safe absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-surface p-4">
            <div className="mb-2 flex justify-end">
              <button onClick={() => setOpen(false)} className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Fechar"><X className="size-5" /></button>
            </div>
            <div className="flex flex-col gap-4">
              {NAV_GROUPS.map((g) => (
                <div key={g.title}>
                  <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-zinc-400 uppercase">{g.title}</p>
                  {g.items.filter((i) => !i.module || allowed[i.module] !== false).map((i) => (
                    <NavLink key={i.href} item={i} pathname={pathname} badge={i.href === "/notificacoes" ? unread : undefined} onClick={() => setOpen(false)} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
