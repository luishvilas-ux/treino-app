import { Suspense } from "react";
import Link from "next/link";
import { House } from "lucide-react";
import { requireFamily, canAccess } from "@/lib/dal";
import { MODULES } from "@/lib/types";
import { SidebarNav, BottomNav } from "@/components/layout/nav";
import { QuickAddButton } from "@/components/layout/quick-add";
import { UserMenu } from "@/components/layout/user-menu";
import { HideValuesButton } from "@/components/layout/ui-prefs";
import { Toaster } from "@/components/layout/toaster";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { supabase, family, member, families } = await requireFamily();
  const { count: unread } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("family_id", family.id)
    .is("read_at", null)
    .is("dismissed_at", null);
  const allowed = Object.fromEntries(Object.keys(MODULES).map((m) => [m, canAccess(member, m)]));

  return (
    <div className="flex min-h-dvh">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-zinc-200 bg-surface md:flex">
        <div className="flex h-16 items-center gap-2.5 px-5">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
            <span className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-white"><House className="size-4.5" /></span>
            <span className="leading-tight">Minha Casa<span className="block max-w-36 truncate text-xs font-normal text-zinc-500">{family.name}</span></span>
          </Link>
        </div>
        <div className="px-3 pb-3"><QuickAddButton variant="sidebar" /></div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Menu principal">
          <SidebarNav unread={unread ?? 0} allowed={allowed} />
        </nav>
        <div className="border-t border-zinc-200 p-3">
          <UserMenu member={member} family={family} families={families} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col md:pl-64 print:pl-0">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200 bg-surface/95 px-4 backdrop-blur md:hidden">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand-600 text-white"><House className="size-4" /></span>
            <span className="max-w-48 truncate">{family.name}</span>
          </Link>
          <HideValuesButton />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:pb-10">{children}</main>
      </div>
      <BottomNav unread={unread ?? 0} allowed={allowed} quickAdd={<QuickAddButton />} />
      <Suspense fallback={null}><Toaster /></Suspense>
    </div>
  );
}
