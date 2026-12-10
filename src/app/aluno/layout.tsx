import { Suspense } from "react";
import Link from "next/link";
import { Bell, Dumbbell, LogOut } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { StudentNav, StudentNavStatic } from "@/components/student/nav";
import { UnreadBadge } from "@/components/notifications/inbox";
import { OfflineSync } from "@/components/student/offline-sync";

export default function StudentLayout({ children }: LayoutProps<"/aluno">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 print:hidden border-b border-zinc-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between px-4">
          <Link href="/aluno" className="flex items-center gap-2.5 font-bold tracking-tight">
            <span className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Dumbbell className="size-4.5" />
            </span>
            Treino App
          </Link>
          <div className="flex items-center gap-1">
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
          <form action={signOut}>
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-lg p-2 text-sm text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            >
              <LogOut className="size-5" /> Sair
            </button>
          </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-5 pb-28 print:max-w-none print:p-0">{children}</main>

      <OfflineSync />
      <Suspense fallback={<StudentNavStatic />}>
        <StudentNav />
      </Suspense>
    </div>
  );
}
