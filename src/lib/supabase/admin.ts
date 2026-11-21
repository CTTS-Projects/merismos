import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/env";

/**
 * Server-only client with the secret key, for scheduled jobs that run with
 * nobody signed in (the Monday report). It bypasses row-level security, so
 * never use it for anything a visitor's request can reach. The one exception
 * is saving a validated early-access request (src/app/actions/access.ts),
 * which only ever inserts into a table nobody can read.
 */
export function createSupabaseAdminClient(): SupabaseClient | null {
  const config = supabaseConfig();
  const secret = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!config || !secret) return null;
  return createClient(config.url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
