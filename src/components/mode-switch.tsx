"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Alternador do treinador entre as duas visões do app:
 * "Aluno" (treina como qualquer aluno) e "Treinador" (só as funções de gestão).
 */
export function ModeSwitch({ className }: { className?: string }) {
  const pathname = usePathname() ?? "";
  const mode = pathname.startsWith("/aluno") ? "aluno" : "treinador";
  const options = [
    { key: "aluno", label: "Aluno", href: "/aluno" },
    { key: "treinador", label: "Treinador", href: "/treinador" },
  ] as const;
  return (
    <div role="group" aria-label="Alternar visão" className={cn("inline-flex rounded-lg bg-zinc-100 p-0.5 text-sm font-medium", className)}>
      {options.map((o) => (
        <Link
          key={o.key}
          href={o.href}
          aria-current={mode === o.key ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-1.5 transition-colors",
            mode === o.key ? "bg-white text-brand-700 shadow-sm" : "text-zinc-500 hover:text-zinc-900",
          )}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}
