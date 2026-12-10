import Link from "next/link";
import { AlertTriangle, ChevronRight, MessageSquareHeart } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { Card } from "@/components/ui/card";
import { plural } from "@/lib/utils";

/** Aviso no Início: feedbacks recebidos e ainda não analisados (com destaque para relatos de dor). */
export async function FeedbackAlerts() {
  const { supabase } = await requireTrainer();
  const { data, error } = await supabase.from("plan_feedbacks").select("id, has_pain").eq("status", "submitted");
  if (error || !data?.length) return null; // sem feedback novo (ou módulo não instalado)
  const pain = data.filter((f) => f.has_pain).length;
  return (
    <Link href={pain ? "/treinador/feedbacks?status=critical" : "/treinador/feedbacks?status=received"} className="mt-6 block">
      <Card className="flex items-center gap-3 border-sky-200 bg-sky-50 p-4 transition-colors hover:bg-sky-100">
        <MessageSquareHeart className="size-6 shrink-0 text-sky-700" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sky-900">{plural(data.length, "feedback novo para analisar", "feedbacks novos para analisar")}</p>
          {pain > 0 && (
            <p className="flex items-center gap-1 text-sm text-red-700">
              <AlertTriangle className="size-3.5" /> {plural(pain, "com relato de dor", "com relato de dor")}
            </p>
          )}
        </div>
        <ChevronRight className="size-5 text-sky-400" />
      </Card>
    </Link>
  );
}
