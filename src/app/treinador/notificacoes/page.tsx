import { Suspense } from "react";
import type { Metadata } from "next";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { NotificationsContent } from "@/components/notifications/page-content";

export const metadata: Metadata = { title: "Notificações" };

export default function NotificationsPage() {
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader backHref="/treinador" backLabel="Início" title="Notificações" />
      <Suspense fallback={<Skeleton className="h-48" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requireTrainer();
  return <NotificationsContent />;
}
