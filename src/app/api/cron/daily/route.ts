import { runConnectionChecks } from "@/lib/connect/check-all";
import { cronAuthorised } from "@/lib/cron-auth";
import { runWeeklyReports } from "@/lib/research/weekly-run";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/**
 * GET /api/cron/daily → the one scheduled job (vercel.json, 08:00 UTC). Every
 * morning it checks every ad connection; on Mondays it then writes and sends
 * the weekly summaries. One job instead of two keeps within Vercel's plan
 * limits. Vercel Cron calls it with "Authorization: Bearer $CRON_SECRET".
 */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) return Response.json({ error: "Set CRON_SECRET to turn on the scheduled jobs." }, { status: 503 });
  if (!cronAuthorised(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const admin = createSupabaseAdminClient();
  if (!admin) return Response.json({ error: "The scheduled jobs need SUPABASE_SECRET_KEY." }, { status: 503 });

  const outcome: Record<string, unknown> = {};
  try {
    outcome.connections = await runConnectionChecks(admin);
  } catch (failure) {
    console.error("[cron/daily] connections", failure);
    outcome.connections = { error: failure instanceof Error ? failure.message : "failed" };
  }
  // The summary is for the week just finished, so it goes out on Monday (UTC).
  if (new Date().getUTCDay() === 1) {
    try {
      outcome.weekly = await runWeeklyReports(admin);
    } catch (failure) {
      console.error("[cron/daily] weekly", failure);
      outcome.weekly = { error: failure instanceof Error ? failure.message : "failed" };
    }
  }
  return Response.json(outcome);
}
