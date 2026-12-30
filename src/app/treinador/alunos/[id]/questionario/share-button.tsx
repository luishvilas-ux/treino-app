"use client";

import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/lib/invite";

/** Abre o WhatsApp com o link do questionário pronto para enviar ao aluno. */
export function ShareQuestionnaire({ id, studentName, phone, kind }: { id: string; studentName: string; phone: string | null; kind: string }) {
  function share() {
    const first = studentName.trim().split(/\s+/)[0];
    const text = [
      `Oi${first ? `, ${first}` : ""}! 👋`,
      kind === "anamnese"
        ? "Preciso que você responda um questionário rápido para eu montar o seu treino:"
        : "Vou montar a sua nova ficha. Responda este questionário rápido (2 min):",
      `${window.location.origin}/aluno/questionario/${id}`,
      "(Você precisa estar logado no Treino App.)",
    ].join("\n");
    window.open(whatsappLink(text, phone), "_blank", "noopener,noreferrer");
  }

  return (
    <Button type="button" size="sm" className="w-fit" onClick={share}>
      <MessageCircle /> Enviar pelo WhatsApp
    </Button>
  );
}
