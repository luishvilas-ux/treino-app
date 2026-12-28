"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { buttonVariants } from "@/components/ui/button";
import { whatsappLink } from "@/lib/invite";

/** Botão que mostra um texto pronto para copiar ou abrir no WhatsApp. */
export function WhatsAppTextButton({ text, label, title }: { text: string; label: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ variant: "outline", size: "sm" })}>
        <MessageCircle className="size-4" /> {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} description="Confira o texto antes de enviar.">
        <div className="space-y-3 p-4 sm:px-5">
          <pre className="max-h-[45dvh] overflow-auto rounded-xl bg-zinc-100 p-3 font-sans text-sm whitespace-pre-wrap">{text}</pre>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(text);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  // sem permissão: o texto continua visível para copiar à mão
                }
              }}
              className={buttonVariants({ variant: "outline" })}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copiado" : "Copiar"}
            </button>
            <a href={whatsappLink(text)} target="_blank" rel="noopener noreferrer" className={buttonVariants({})}>
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          </div>
        </div>
      </Modal>
    </>
  );
}
