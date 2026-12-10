"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDownCircle, ArrowLeftRight, ArrowUpCircle, CalendarPlus, Fuel, ListPlus, Plus, ShoppingCart, Wrench } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

export const QUICK_ACTIONS = [
  { href: "/financeiro/lancamentos/novo?tipo=expense", label: "Nova despesa", icon: ArrowDownCircle, tone: "text-red-700 bg-red-50" },
  { href: "/financeiro/lancamentos/novo?tipo=income", label: "Nova receita", icon: ArrowUpCircle, tone: "text-brand-700 bg-brand-50" },
  { href: "/financeiro/contas?transferir=1", label: "Transferência", icon: ArrowLeftRight, tone: "text-sky-700 bg-sky-50" },
  { href: "/veiculos/abastecimento", label: "Abastecimento", icon: Fuel, tone: "text-violet-700 bg-violet-50" },
  { href: "/veiculos/manutencao", label: "Manutenção", icon: Wrench, tone: "text-violet-700 bg-violet-50" },
  { href: "/rotinas/nova", label: "Tarefa", icon: ListPlus, phase: 4 },
  { href: "/agenda/novo", label: "Compromisso", icon: CalendarPlus, phase: 4 },
  { href: "/compras/nova", label: "Compra", icon: ShoppingCart, phase: 4 },
] as const;

export function QuickActionsGrid({ onNavigate, compact }: { onNavigate?: () => void; compact?: boolean }) {
  return (
    <div className={cn("grid gap-2", compact ? "grid-cols-4 sm:grid-cols-8" : "grid-cols-2 sm:grid-cols-4")}>
      {QUICK_ACTIONS.map((a) => {
        const inner = (
          <>
            <span className={cn("flex size-10 items-center justify-center rounded-full", "phase" in a ? "bg-zinc-100 text-zinc-400" : a.tone)}>
              <a.icon className="size-5" />
            </span>
            <span className="text-center text-xs font-medium leading-tight">{a.label}</span>
            {"phase" in a && <span className="text-[10px] text-zinc-400">Fase {a.phase}</span>}
          </>
        );
        return "phase" in a ? (
          <span key={a.label} className="flex cursor-not-allowed flex-col items-center gap-1.5 rounded-xl p-2 text-zinc-400" title={`Disponível na Fase ${a.phase}`}>
            {inner}
          </span>
        ) : (
          <Link key={a.label} href={a.href} onClick={onNavigate} className="flex flex-col items-center gap-1.5 rounded-xl p-2 text-zinc-800 hover:bg-zinc-100">
            {inner}
          </Link>
        );
      })}
    </div>
  );
}

/** Botão "+" de lançamento rápido. */
export function QuickAddButton({ variant = "fab" }: { variant?: "fab" | "sidebar" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Lançamento rápido"
        className={
          variant === "fab"
            ? "-mt-6 flex size-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-600/40 hover:bg-brand-700"
            : "flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
        }
      >
        <Plus className={variant === "fab" ? "size-7" : "size-4"} />
        {variant === "sidebar" && "Lançamento rápido"}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Lançamento rápido" description="O que você quer registrar?">
        <QuickActionsGrid onNavigate={() => setOpen(false)} />
      </Modal>
    </>
  );
}
