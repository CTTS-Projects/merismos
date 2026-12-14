import { runAgentForAll } from "@/lib/agent/run";
import { cronAuthorised } from "@/lib/cron-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/**
 * GET /api/cron/agent → the afternoon run (vercel.json, 15:00 UTC): replies,
 * meetings and due follow-ups for every workspace, so answers don't wait a
 * day. Ads are left to the morning run, when the day's numbers are in.
 */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) return Response.json({ error: "Set CRON_SECRET to turn on the scheduled jobs." }, { status: 503 });
  if (!cronAuthorised(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const admin = createSupabaseAdminClient();
  if (!admin) return Response.json({ error: "The scheduled jobs need SUPABASE_SECRET_KEY." }, { status: 503 });
  try {
    return Response.json({ agent: await runAgentForAll(admin, { trigger: "schedule", areas: ["outreach"], deadline: Date.now() + 240_000 }) });
  } catch (failure) {
    console.error("[cron/agent]", failure);
    return Response.json({ error: failure instanceof Error ? failure.message : "failed" }, { status: 500 });
  }
}
