import { Suspense } from "react";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { FeedbackSettingsForm } from "@/components/feedback/settings-form";
import { getFeedbackSettings } from "@/lib/feedback/data";
import { saveFeedbackSettings } from "../actions";

export const metadata: Metadata = { title: "Configurações de feedback" };

export default function FeedbackSettingsPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        backHref="/treinador/feedbacks"
        backLabel="Feedbacks e Renovações"
        title="Configurações de feedback"
        description="Quando o formulário abre, quais avisos são enviados e o que é obrigatório."
      />
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const { profile, supabase } = await requireTrainer();
  const settings = await getFeedbackSettings(supabase, profile.id);
  if (!settings) {
    return (
      <Card className="p-6 text-sm text-zinc-600">
        Rode <code>supabase/migrations/004_feedback.sql</code> no SQL Editor do Supabase para ativar este módulo.
      </Card>
    );
  }
  return <FeedbackSettingsForm action={saveFeedbackSettings} settings={settings} />;
}
