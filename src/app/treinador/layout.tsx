import { Suspense } from "react";
import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { TrainerNav, TrainerNavStatic } from "@/components/trainer/nav";
import { UserMenu } from "@/components/trainer/user-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { UnreadBadge } from "@/components/notifications/inbox";
import { ModeSwitch } from "@/components/mode-switch";

/** Bolinha de avisos não lidos no menu (carrega à parte para não atrasar a página). */
function Badge() {
  return (
    <Suspense fallback={null}>
      <UnreadBadge />
    </Suspense>
  );
}

function Brand({ iconOnly = false }: { iconOnly?: boolean }) {
  return (
    <Link href="/treinador" className="flex items-center gap-2.5 font-bold tracking-tight text-zinc-900">
      <span className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-white">
        <Dumbbell className="size-4.5" />
      </span>
      <span className={iconOnly ? "sr-only" : undefined}>Treino App</span>
    </Link>
  );
}

export default function TrainerLayout({ children }: LayoutProps<"/treinador">) {
  return (
    <div className="flex min-h-dvh">
      {/* Menu lateral (tablet/desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 print:!hidden flex-col border-r border-zinc-200 bg-surface md:flex">
        <div className="flex h-16 items-center px-5">
          <Brand />
        </div>
        <div className="px-3 pb-2">
          <Suspense fallback={<Skeleton className="h-9 w-full" />}>
            <ModeSwitch className="w-full [&>a]:flex-1 [&>a]:text-center" />
          </Suspense>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Menu principal">
          <Suspense fallback={<TrainerNavStatic variant="sidebar" />}>
            <TrainerNav variant="sidebar" badge={<Badge />} />
          </Suspense>
        </nav>
        <div className="border-t border-zinc-200 p-3">
          <Suspense fallback={<Skeleton className="h-10 w-full" />}>
            <UserMenu />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col md:pl-64 print:pl-0">
        {/* Topo (celular) */}
        <header className="sticky top-0 z-20 flex h-14 print:hidden items-center justify-between border-b border-zinc-200 bg-surface/90 px-4 backdrop-blur md:hidden">
          <Brand iconOnly />
          <Suspense fallback={<Skeleton className="h-9 w-36" />}>
            <ModeSwitch />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-8 w-16" />}>
            <UserMenu compact />
          </Suspense>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:px-8 md:pb-12 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* Barra inferior (celular) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 print:hidden border-t border-zinc-200 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label="Menu principal"
      >
        <Suspense fallback={<TrainerNavStatic variant="bottom" />}>
          <TrainerNav variant="bottom" badge={<Badge />} />
        </Suspense>
      </nav>
    </div>
  );
}
