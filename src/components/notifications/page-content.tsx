import "server-only";
import { getCurrentProfile } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { getVapidKeys } from "@/lib/push";
import { NotificationSettings } from "./notification-settings";
import { NotificationInbox } from "./inbox";

export async function NotificationsContent() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const supabase = await createClient();
  const { data: prefs } = await supabase.from("notification_prefs").select("training_days").eq("user_id", profile.id).maybeSingle();
  return (
    <>
    <NotificationInbox />
    <NotificationSettings
      vapidPublicKey={getVapidKeys()?.publicKey ?? null}
      role={profile.role}
      trainingDays={prefs?.training_days ?? [1, 2, 3, 4, 5]}
    />
    </>
  );
}
