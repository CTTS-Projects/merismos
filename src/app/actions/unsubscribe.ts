"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Stops follow-up emails for the lead with this token. Returns the business's name, or null when the link doesn't work. */
export async function unsubscribe(token: string): Promise<string | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("follow_up_unsubscribe", { p_token: token });
  return error ? null : ((data as string | null) ?? null);
}
