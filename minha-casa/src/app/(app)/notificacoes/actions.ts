"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { requireFamily } from "@/lib/dal";

export async function markRead(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  const id = String(formData.get("id") ?? "");
  let q = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("family_id", family.id).is("read_at", null);
  if (id) q = q.eq("id", id);
  await q;
  revalidatePath("/", "layout");
  return {};
}

export async function dismiss(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, family } = await requireFamily();
  await supabase.from("notifications").update({ dismissed_at: new Date().toISOString(), read_at: new Date().toISOString() })
    .eq("family_id", family.id).eq("id", String(formData.get("id")));
  revalidatePath("/", "layout");
  return {};
}
