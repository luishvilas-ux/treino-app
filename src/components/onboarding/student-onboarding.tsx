"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const KEY = "primeiro-acesso-fechado";

type Env = { installed: boolean; notifications: "granted" | "denied" | "default" | "unsupported"; ios: boolean };

function readEnv(): Env {
  const installed =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const notifications =
    typeof Notification === "undefined" || !("serviceWorker" in navigator) ? "unsupported" : Notification.permission;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return { installed, notifications, ios };
}

function Step({
  done,
  title,
  children,
  open,
  onToggle,
}: {
  done: boolean;
  title: string;
  children: React.ReactNode;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <li className="py-2.5">
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-3 text-left" aria-expanded={open}>
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full border",
            done ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 bg-surface",
          )}
        >
          {done && <Check className="size-4" />}
        </span>
        <span className={cn("flex-1 font-medium", done && "text-zinc-400 line-through")}>{title}</span>
        <ChevronDown className={cn("size-4 text-zinc-400 transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="mt-2 ml-9 text-sm text-zinc-600">{children}</div>}
    </li>
  );
}

/** Primeiros passos do aluno: instalar o app, ativar avisos e registrar o primeiro treino. */
export function StudentOnboarding({ hasWorkout }: { hasWorkout: boolean }) {
  const [env, setEnv] = useState<Env | null>(null);
  const [hidden, setHidden] = useState(true);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setEnv(readEnv());
        setHidden(!!localStorage.getItem(KEY));
      } catch {
        setHidden(true);
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  if (!env || hidden) return null;
  const steps = [env.installed, env.notifications === "granted", hasWorkout];
  const doneCount = steps.filter(Boolean).length;
  if (doneCount === steps.length) return null;
  const firstPending = steps.findIndex((d) => !d);
  const current = open ?? firstPending;
  const toggle = (i: number) => setOpen(current === i ? -1 : i);

  return (
    <Card className="p-4">
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <p className="font-semibold">Primeiros passos</p>
          <p className="text-sm text-zinc-500">
            {doneCount} de {steps.length} concluídos
          </p>
        </div>
        <button
          type="button"
          aria-label="Fechar primeiros passos"
          onClick={() => {
            localStorage.setItem(KEY, "1");
            setHidden(true);
          }}
          className="-m-1 rounded p-1 text-zinc-400 hover:bg-zinc-100"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100">
        <div className="h-full rounded-full bg-brand-500" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <ol className="mt-1 divide-y divide-zinc-100">
        <Step done={steps[0]} title="Instale o app na tela inicial" open={current === 0} onToggle={() => toggle(0)}>
          {env.installed ? (
            <p>Pronto! Você já está usando o app instalado.</p>
          ) : env.ios ? (
            <p>
              No Safari, toque em <strong>Compartilhar</strong> (quadrado com seta para cima) e depois em{" "}
              <strong>Adicionar à Tela de Início</strong>. Abra o app pelo novo ícone.
            </p>
          ) : (
            <p>
              No Chrome, toque nos <strong>três pontinhos</strong> (⋮) e depois em <strong>Instalar app</strong> ou{" "}
              <strong>Adicionar à tela inicial</strong>. Abra o app pelo novo ícone.
            </p>
          )}
        </Step>
        <Step done={steps[1]} title="Ative as notificações" open={current === 1} onToggle={() => toggle(1)}>
          {env.notifications === "unsupported" ? (
            <p>
              {env.ios
                ? "No iPhone, as notificações só funcionam com o app instalado na tela inicial. Instale primeiro e abra pelo ícone."
                : "Este navegador não aceita notificações. Tente pelo Chrome."}
            </p>
          ) : env.notifications === "denied" ? (
            <p>
              As notificações foram bloqueadas. Libere nas configurações do celular (Notificações → este app) e depois volte
              aqui.
            </p>
          ) : (
            <p>
              Assim você recebe o aviso de fim do descanso, lembretes e recados do seu treinador.{" "}
              <Link href="/aluno/notificacoes" className="font-medium text-brand-700 underline">
                Ativar agora
              </Link>
            </p>
          )}
        </Step>
        <Step done={steps[2]} title="Registre seu primeiro treino" open={current === 2} onToggle={() => toggle(2)}>
          <p>
            Toque no treino <strong>Sugerido hoje</strong> e em <strong>Iniciar treino</strong>. Em cada série, confira a carga
            e as repetições e toque no ✓. O descanso começa sozinho. No fim, toque em <strong>Finalizar treino</strong>.
          </p>
        </Step>
      </ol>
    </Card>
  );
}
