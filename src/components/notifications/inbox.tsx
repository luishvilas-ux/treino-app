import "server-only";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { getCurrentProfile } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn, relativeDay } from "@/lib/utils";
import { markAllNotificationsRead } from "./actions";

/** Avisos dentro do app (feedback e renovação). Aparece só se houver algum. */
export async function NotificationInbox() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_notifications")
    .select("id, title, body, url, read_at, created_at")
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error || !data?.length) return null;
  const unread = data.filter((n) => !n.read_at).length;

  return (
    <Card className="mb-4">
      <CardHeader className="items-center">
        <CardTitle className="flex items-center gap-2">
          <Bell className="size-4" /> Avisos {unread > 0 && <span className="text-sm font-normal text-zinc-500">({unread} novos)</span>}
        </CardTitle>
        {unread > 0 && (
          <ActionForm action={markAllNotificationsRead}>
            <SubmitButton size="sm" variant="ghost">
              <CheckCheck /> Marcar como lidos
            </SubmitButton>
          </ActionForm>
        )}
      </CardHeader>
      <ul className="divide-y divide-zinc-100">
        {data.map((n) => {
          const inner = (
            <div className="flex gap-3">
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-brand-600")} />
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm", !n.read_at && "font-semibold")}>{n.title}</p>
                {n.body && <p className="text-sm text-zinc-600">{n.body}</p>}
                <p className="text-xs text-zinc-400">{relativeDay(n.created_at)}</p>
              </div>
            </div>
          );
          return (
            <li key={n.id}>
              {n.url?.startsWith("/") ? (
                <Link href={n.url} className="block px-4 py-3 hover:bg-zinc-50 sm:px-5">
                  {inner}
                </Link>
              ) : (
                <div className="px-4 py-3 sm:px-5">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Número de avisos não lidos (bolinha no sino). */
export async function UnreadBadge() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("app_notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", profile.id)
    .is("read_at", null);
  if (error || !count) return null;
  return (
    <span className="absolute -top-0.5 -right-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-4.5 font-bold text-white">
      {count > 9 ? "9+" : count}
      <span className="sr-only"> avisos não lidos</span>
    </span>
  );
}
