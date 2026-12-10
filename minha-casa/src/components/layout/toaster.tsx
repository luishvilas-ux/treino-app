"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

const MESSAGES: Record<string, string> = {
  salvo: "Lançamento salvo.",
  excluido: "Registro excluído.",
  duplicado: "Lançamento duplicado. Revise e salve.",
  bemvindo: "Tudo pronto! Bem-vindo(a) ao Minha Casa.",
  alterada: "Senha alterada com sucesso.",
  transferido: "Transferência registrada.",
};

/** Feedback visual: lê ?ok=... (ou ?bemvindo / ?senha) e mostra um aviso por 3s. */
export function Toaster() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = params.get("ok") ?? (params.get("bemvindo") ? "bemvindo" : params.get("senha"));
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!key || !MESSAGES[key]) return;
    const message = MESSAGES[key];
    // Atualizações em callbacks de timer (não durante o efeito).
    setTimeout(() => setMsg(message), 0);
    setTimeout(() => setMsg((m) => (m === message ? null : m)), 3500);
    const next = new URLSearchParams(params);
    ["ok", "bemvindo", "senha"].forEach((k) => next.delete(k));
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!msg) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-4 z-[60] flex justify-center px-4">
      <div className="flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-3 text-sm font-medium text-zinc-50 shadow-lg">
        <CheckCircle2 className="size-4 text-emerald-400" />
        {msg}
      </div>
    </div>
  );
}
