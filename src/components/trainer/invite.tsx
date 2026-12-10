"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Copy, MessageCircle, Send, X } from "lucide-react";
import { inviteMessage, whatsappLink } from "@/lib/invite";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";

/*
  A senha inicial só existe na aba onde o aluno foi cadastrado: o formulário a
  guarda no sessionStorage (nunca vai para o servidor nem para o endereço da
  página), ela vale por 30 minutos e é apagada ao tocar em "Concluído".
*/
const KEY = (email: string) => `convite:${email.trim().toLowerCase()}`;
const TTL = 30 * 60 * 1000;

/** Chamado pelo formulário de cadastro, logo antes de enviar. */
export function rememberInitialPassword(email: string, password: string) {
  try {
    if (email && password) sessionStorage.setItem(KEY(email), JSON.stringify({ password, at: Date.now() }));
  } catch {
    // Navegação privada sem armazenamento: o convite sai sem a senha.
  }
}

function readPassword(email: string): string | null {
  try {
    const raw = sessionStorage.getItem(KEY(email));
    if (!raw) return null;
    const { password, at } = JSON.parse(raw) as { password: string; at: number };
    if (Date.now() - at > TTL) {
      sessionStorage.removeItem(KEY(email));
      return null;
    }
    return password;
  } catch {
    return null;
  }
}

function forget(email: string) {
  try {
    sessionStorage.removeItem(KEY(email));
  } catch {}
}

const noop = () => () => {};
const useClientValue = <T,>(get: () => T, server: T) => useSyncExternalStore(noop, get, () => server);

type Props = { studentName: string; email: string; phone: string | null; trainerName: string | null };

function InviteBody({ message, phone, onDone }: { message: string; phone: string | null; onDone?: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }
  return (
    <div className="flex flex-col gap-3">
      <pre className="max-h-64 overflow-y-auto rounded-lg bg-zinc-50 p-3 font-sans text-sm whitespace-pre-wrap text-zinc-700">{message}</pre>
      <div className="flex flex-wrap gap-2">
        <a href={whatsappLink(message, phone)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ className: "flex-1" })}>
          <Send /> Enviar no WhatsApp
        </a>
        <Button variant="outline" onClick={copy}>
          {copied ? <Check /> : <Copy />} {copied ? "Copiado!" : "Copiar"}
        </Button>
        {onDone && (
          <Button variant="ghost" onClick={onDone}>
            Concluído
          </Button>
        )}
      </div>
      {!phone && <p className="text-xs text-zinc-500">Sem telefone cadastrado: o WhatsApp vai pedir para você escolher o contato.</p>}
    </div>
  );
}

/** Cartão que aparece logo após cadastrar o aluno, com a mensagem pronta (inclui a senha inicial). */
export function NewStudentInvite(props: Props) {
  const password = useClientValue(() => readPassword(props.email), null);
  const origin = useClientValue(() => window.location.origin, "");
  const [hidden, setHidden] = useState(false);
  if (hidden || !origin) return null;

  const message = inviteMessage({ ...props, siteUrl: origin, password });
  const done = () => {
    forget(props.email);
    setHidden(true);
  };
  return (
    <Card className="mb-4 border-brand-200 p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-semibold">
            <MessageCircle className="size-5 text-brand-600" /> Aluno cadastrado! Envie o convite
          </p>
          <p className="text-sm text-zinc-500">
            {password
              ? "A mensagem já tem o link, o e-mail e a senha inicial."
              : "A mensagem já tem o link e o e-mail. Combine a senha com o aluno."}
          </p>
        </div>
        <button type="button" onClick={done} className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100" aria-label="Fechar">
          <X className="size-4" />
        </button>
      </div>
      <InviteBody message={message} phone={props.phone} onDone={done} />
    </Card>
  );
}

/** Botão "Convite" na página do aluno, para reenviar o acesso a qualquer momento (sem a senha). */
export function InviteButton(props: Props) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setMessage(inviteMessage({ ...props, siteUrl: window.location.origin, password: readPassword(props.email) }));
          setOpen(true);
        }}
      >
        <Send /> Convite
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Enviar convite" description="Mensagem com o link do app e o login do aluno.">
        <InviteBody message={message} phone={props.phone} />
      </Modal>
    </>
  );
}
