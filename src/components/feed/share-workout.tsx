"use client";

import { useState } from "react";
import { Download, Loader2, MessageCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/invite";

/**
 * Compartilha a imagem do treino. No celular abre o menu do aparelho (Instagram,
 * WhatsApp, etc.). Onde isso não existe (computador), mostra a imagem para baixar
 * e um atalho para o WhatsApp.
 */
export function ShareWorkoutButton({
  logId,
  sessionName,
  text,
  className,
  compact = false,
  children,
}: {
  logId: string;
  sessionName: string;
  /** Texto que vai junto (padrão: "Treino X concluído! 💪"). */
  text?: string;
  className?: string;
  compact?: boolean;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fallback, setFallback] = useState<string | null>(null);
  const message = text ?? `Treino ${sessionName} concluído! 💪`;
  const fileName = `treino-${sessionName.toLowerCase().replace(/[^a-z0-9]+/gi, "-") || "app"}.png`;

  async function share() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/aluno/historico/${logId}/imagem`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: message });
        } catch (e) {
          if ((e as DOMException)?.name !== "AbortError") throw e;
        }
      } else {
        setFallback(URL.createObjectURL(blob));
      }
    } catch {
      setError("Não deu para gerar a imagem. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  function close() {
    if (fallback) URL.revokeObjectURL(fallback);
    setFallback(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={share}
        disabled={busy}
        className={cn(
          compact
            ? "flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-brand-700 hover:bg-brand-50"
            : "flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-surface px-4 text-sm font-medium hover:bg-zinc-50",
          "disabled:opacity-60",
          className,
        )}
      >
        {busy ? <Loader2 className="size-5 animate-spin" /> : null}
        {children}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <Modal open={!!fallback} onClose={close} title="Compartilhar treino" description="No celular, o botão abre direto o Instagram e o WhatsApp.">
        {fallback && (
          <div className="space-y-4 p-4 sm:px-5">
            {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada na hora (blob) */}
            <img src={fallback} alt="Imagem do treino" className="mx-auto max-h-[50dvh] rounded-xl shadow" />
            <a
              href={fallback}
              download={fileName}
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white"
            >
              <Download className="size-5" /> Baixar imagem (para o Instagram)
            </a>
            <a
              href={whatsappLink(message)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-300 px-4 text-sm font-medium"
            >
              <MessageCircle className="size-5" /> Enviar texto no WhatsApp
            </a>
          </div>
        )}
      </Modal>
    </>
  );
}
