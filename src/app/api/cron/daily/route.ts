import { runAgentForAll } from "@/lib/agent/run";
import { runConnectionChecks } from "@/lib/connect/check-all";
import { cronAuthorised } from "@/lib/cron-auth";
import { runWeeklyReports } from "@/lib/research/weekly-run";
import { runSeoWatch } from "@/lib/seo/search-console";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/**
 * GET /api/cron/daily → the morning job (vercel.json, 08:00 UTC). It checks
 * every ad connection, updates published SEO pages from Search Console, then
 * runs the agent for every workspace (ads and outreach), and on Mondays writes and sends the weekly summaries. Vercel
 * Cron calls it with "Authorization: Bearer $CRON_SECRET".
 */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) return Response.json({ error: "Set CRON_SECRET to turn on the scheduled jobs." }, { status: 503 });
  if (!cronAuthorised(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const admin = createSupabaseAdminClient();
  if (!admin) return Response.json({ error: "The scheduled jobs need SUPABASE_SECRET_KEY." }, { status: 503 });

  const started = Date.now();
  const outcome: Record<string, unknown> = {};
  try {
    outcome.connections = await runConnectionChecks(admin);
  } catch (failure) {
    console.error("[cron/daily] connections", failure);
    outcome.connections = { error: failure instanceof Error ? failure.message : "failed" };
  }
  try {
    // Published SEO pages, for 60 days: a few quick Search Console reads.
    outcome.seo = await runSeoWatch(admin, started + 60_000);
  } catch (failure) {
    console.error("[cron/daily] seo", failure);
    outcome.seo = { error: failure instanceof Error ? failure.message : "failed" };
  }
  try {
    // Leave time for Monday's summaries.
    outcome.agent = await runAgentForAll(admin, { trigger: "schedule", deadline: started + (new Date().getUTCDay() === 1 ? 150_000 : 240_000) });
  } catch (failure) {
    console.error("[cron/daily] agent", failure);
    outcome.agent = { error: failure instanceof Error ? failure.message : "failed" };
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
