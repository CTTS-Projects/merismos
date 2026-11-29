import { runConnectionChecks } from "@/lib/connect/check-all";
import { cronAuthorised } from "@/lib/cron-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/**
 * GET /api/cron/connections → checks every saved ad connection now. The
 * schedule lives in /api/cron/daily, which does this every morning; this
 * route is for running it by hand with "Authorization: Bearer $CRON_SECRET".
 */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) return Response.json({ error: "Set CRON_SECRET to turn on the daily connection check." }, { status: 503 });
  if (!cronAuthorised(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const admin = createSupabaseAdminClient();
  if (!admin) return Response.json({ error: "The connection check needs SUPABASE_SECRET_KEY." }, { status: 503 });
  try {
    return Response.json(await runConnectionChecks(admin));
  } catch (failure) {
    return Response.json({ error: failure instanceof Error ? failure.message : "failed" }, { status: 500 });
  }
}
