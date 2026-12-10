import Link from "next/link";
import { MessageSquareHeart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { studentCanEdit, studentFeedbackLabel, trainingStatus } from "@/lib/feedback/core";
import { formatDate } from "@/lib/utils";

export const FEEDBACK_INVITE =
  "Seu ciclo de treinamento está chegando ao fim! Conte-nos como foi sua experiência para que possamos preparar um novo treino ainda mais adequado aos seus objetivos.";

/** Card do ciclo na tela inicial do aluno. Não bloqueia nada: a ficha continua acessível. */
export function StudentFeedbackCard({
  planId,
  endDate,
  daysLeft,
  status,
}: {
  planId: string;
  endDate: string | null;
  daysLeft: number | null;
  status: string | null;
}) {
  const training = trainingStatus(daysLeft);
  const fb = studentFeedbackLabel(status);
  const answered = status === "submitted" || !studentCanEdit(status);
  const cta = !status || status === "requested" ? "Avaliar meu treinamento" : status === "draft" ? "Continuar avaliação" : studentCanEdit(status) ? "Ver ou editar respostas" : "Ver minhas respostas";

  return (
    <div className="rounded-xl border border-brand-200 bg-gradient-to-b from-brand-50 to-white p-4">
      <div className="flex items-start gap-3">
        <span className="rounded-full bg-brand-100 p-2 text-brand-700">
          <MessageSquareHeart className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-zinc-900">{answered ? "Obrigado pelo feedback!" : "Como foi este ciclo?"}</p>
          <p className="mt-1 text-sm text-zinc-700">
            {answered
              ? "Seu professor vai usar suas respostas para preparar o próximo treino."
              : FEEDBACK_INVITE}
          </p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg bg-surface/70 p-2">
          <dt className="text-xs text-zinc-500">Término</dt>
          <dd className="font-medium">{endDate ? formatDate(endDate) : "—"}</dd>
        </div>
        <div className="rounded-lg bg-surface/70 p-2">
          <dt className="text-xs text-zinc-500">Dias restantes</dt>
          <dd className="font-medium">{daysLeft === null ? "—" : daysLeft < 0 ? "Encerrado" : daysLeft}</dd>
        </div>
        <div className="rounded-lg bg-surface/70 p-2">
          <dt className="text-xs text-zinc-500">Treino</dt>
          <dd>
            <Badge tone={training.tone}>{training.label}</Badge>
          </dd>
        </div>
        <div className="rounded-lg bg-surface/70 p-2">
          <dt className="text-xs text-zinc-500">Feedback</dt>
          <dd>
            <Badge tone={fb.tone}>{fb.label}</Badge>
          </dd>
        </div>
      </dl>
      <Link
        href={`/aluno/feedback/${planId}`}
        className={buttonVariants({ size: "lg", variant: answered ? "outline" : "primary", className: "mt-3 w-full" })}
      >
        {cta}
      </Link>
    </div>
  );
}
