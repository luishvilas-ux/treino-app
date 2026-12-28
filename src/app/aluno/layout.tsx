import { Suspense } from "react";
import Link from "next/link";
import { Bell, Dumbbell, LayoutDashboard } from "lucide-react";
import { getCurrentProfile } from "@/lib/dal";
import { StudentNav, StudentNavStatic } from "@/components/student/nav";
import { UnreadBadge } from "@/components/notifications/inbox";
import { OfflineSync } from "@/components/student/offline-sync";

export default function StudentLayout({ children }: LayoutProps<"/aluno">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 print:hidden border-b border-zinc-200 bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between px-4">
          <Link href="/aluno" className="flex items-center gap-2.5 font-bold tracking-tight">
            <span className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Dumbbell className="size-4.5" />
            </span>
            Treino App
          </Link>
          <Suspense fallback={null}>
            <HeaderActions />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-5 pb-28 print:max-w-none print:p-0">
        {children}
      </main>

      <OfflineSync />
      <Suspense fallback={<StudentNavStatic />}>
        <NavFor />
      </Suspense>
    </div>
  );
}

/** Aluno: sino de avisos. Treinador em "Meus treinos": atalho de volta ao painel. */
async function HeaderActions() {
  const profile = await getCurrentProfile();
  if (profile?.role === "trainer") {
    return (
      <Link
        href="/treinador"
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50"
      >
        <LayoutDashboard className="size-4.5" /> Painel
      </Link>
    );
  }
  return (
    <Link
      href="/aluno/notificacoes"
      aria-label="Notificações"
      className="relative rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
    >
      <Bell className="size-5" />
      <Suspense fallback={null}>
        <UnreadBadge />
      </Suspense>
    </Link>
  );
}

async function NavFor() {
  const profile = await getCurrentProfile();
  return <StudentNav trainerMode={profile?.role === "trainer"} />;
}
