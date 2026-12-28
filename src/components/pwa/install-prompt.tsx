"use client";

import { useState, useSyncExternalStore } from "react";
import { CircleCheck, Download, PlusSquare, Share, Smartphone, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { buttonVariants } from "@/components/ui/button";

/*
 * Convite para instalar o app na tela inicial.
 * Android/Chrome: usa o pedido de instalação do próprio navegador (um toque).
 * iPhone/iPad: mostra o passo a passo do Safari (a Apple não permite o botão direto).
 * Some quando o app já está instalado ou se a pessoa dispensar (volta depois de 30 dias).
 */

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Mode = "hidden" | "android" | "ios";

const KEY = "instalar-app-dispensado-ate";
let deferred: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    emit();
  });
}

function read(): Mode {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  let dismissed = false;
  try {
    dismissed = Number(localStorage.getItem(KEY) ?? 0) > Date.now();
  } catch {
    // sem armazenamento: mostra
  }
  if (standalone || installed || dismissed) return "hidden";
  if (deferred) return "android";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // Navegador sem pedido de instalação (computador, Firefox...): não incomoda.
  return ios ? "ios" : "hidden";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function InstallPrompt({ className = "mb-4" }: { className?: string }) {
  const mode = useSyncExternalStore(subscribe, read, (): Mode => "hidden");
  const [guide, setGuide] = useState(false);
  if (mode === "hidden" && !guide) return null;

  function dismiss() {
    try {
      localStorage.setItem(KEY, String(Date.now() + 30 * 86_400_000));
    } catch {
      // ignora
    }
    emit();
  }

  async function install() {
    if (mode === "ios" || !deferred) return setGuide(true);
    const ev = deferred;
    deferred = null;
    await ev.prompt();
    await ev.userChoice.catch(() => null);
    emit();
  }

  return (
    <>
      {mode !== "hidden" && (
        <div className={`motion-fade-up ${className} flex items-center gap-3 rounded-2xl bg-brand-600 p-3 pr-2 text-white shadow-sm print:hidden`}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Smartphone className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Instale o Treino App</p>
            <p className="text-xs text-white/85">Abre mais rápido, em tela cheia e com avisos.</p>
          </div>
          <button
            type="button"
            onClick={install}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-semibold text-brand-700 transition-transform active:scale-95"
          >
            <Download className="size-4" /> Instalar
          </button>
          <button type="button" onClick={dismiss} className="rounded-lg p-1.5 text-white/80 hover:bg-white/10" aria-label="Agora não">
            <X className="size-4" />
          </button>
        </div>
      )}

      <Modal open={guide} onClose={() => setGuide(false)} title="Instalar no iPhone" description="Leva 10 segundos, no Safari.">
        <ol className="space-y-4 p-4 sm:px-5">
          <GuideStep n={1} icon={<Share className="size-5" />}>
            Toque em <strong>Compartilhar</strong> (o quadrado com a seta para cima), na barra do Safari.
          </GuideStep>
          <GuideStep n={2} icon={<PlusSquare className="size-5" />}>
            Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
          </GuideStep>
          <GuideStep n={3} icon={<CircleCheck className="size-5" />}>
            Toque em <strong>Adicionar</strong> e abra o app pelo novo ícone na tela inicial.
          </GuideStep>
          <li>
            <button type="button" onClick={() => setGuide(false)} className={buttonVariants({ className: "w-full" })}>
              Entendi
            </button>
          </li>
        </ol>
      </Modal>
    </>
  );
}

function GuideStep({ n, icon, children }: { n: number; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">{icon}</span>
      <p className="pt-1 text-sm text-zinc-700">
        <span className="font-semibold text-zinc-900">{n}. </span>
        {children}
      </p>
    </li>
  );
}
