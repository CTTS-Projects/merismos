import { cronAuthorised } from "@/lib/cron-auth";
import { runWeeklyReports } from "@/lib/research/weekly-run";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/**
 * GET /api/cron/weekly → writes and sends every workspace's weekly summary now.
 * The schedule lives in /api/cron/daily, which does this on Mondays; this
 * route is for running it by hand with "Authorization: Bearer $CRON_SECRET".
 */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) return Response.json({ error: "Set CRON_SECRET to turn on the Monday report." }, { status: 503 });
  if (!cronAuthorised(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const admin = createSupabaseAdminClient();
  if (!admin) return Response.json({ error: "The Monday report needs SUPABASE_SECRET_KEY." }, { status: 503 });
  try {
    return Response.json(await runWeeklyReports(admin));
  } catch (failure) {
    return Response.json({ error: failure instanceof Error ? failure.message : "failed" }, { status: 500 });
  }
}
