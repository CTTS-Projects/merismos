import type { SupabaseClient } from "@supabase/supabase-js";
import { LIVE_PLATFORMS, PLATFORM_NAMES, type LiveAdPlatform } from "@/lib/ads/check";
import { emailReady, sendEmail } from "@/lib/delivery/email";
import { siteUrl } from "@/lib/site";
import { checkConnection, markAlerted, type CheckOutcome } from "./health.ts";
import { alertEmail } from "./health-rules.ts";

export type ConnectionCheckResult = { workspace: string; platform: LiveAdPlatform; result: string; emailed?: boolean; error?: string };

/**
 * Checks every saved ad connection (src/lib/connect/health.ts) and emails
 * each workspace's owners and editors once per new problem, or when a
 * connection is about to run out. Runs every morning from /api/cron/daily.
 */
export async function runConnectionChecks(admin: SupabaseClient): Promise<{ checked: number; results: ConnectionCheckResult[] }> {
  type Row = { workspace_id: string; platform: LiveAdPlatform; alerted?: string | null };
  let { data, error } = (await admin.from("connections").select("workspace_id, platform, alerted").in("platform", LIVE_PLATFORMS).limit(2000)) as { data: Row[] | null; error: { message: string } | null };
  // Before migration 0007 there's no "alerted" column: check anyway, without remembering alerts.
  if (error) ({ data, error } = (await admin.from("connections").select("workspace_id, platform").in("platform", LIVE_PLATFORMS).limit(2000)) as { data: Row[] | null; error: { message: string } | null });
  if (error) throw new Error(error.message);

  const byWorkspace = new Map<string, { platform: LiveAdPlatform; alerted: string | null }[]>();
  for (const row of data ?? []) {
    const list = byWorkspace.get(row.workspace_id) ?? [];
    list.push({ platform: row.platform, alerted: row.alerted ?? null });
    byWorkspace.set(row.workspace_id, list);
  }

  const results: ConnectionCheckResult[] = [];
  for (const [workspaceId, rows] of byWorkspace) {
    const outcomes: CheckOutcome[] = [];
    for (const row of rows) {
      try {
        const outcome = await checkConnection(admin, workspaceId, row.platform, row.alerted);
        if (!outcome) continue;
        outcomes.push(outcome);
        results.push({ workspace: workspaceId, platform: row.platform, result: outcome.health.kind });
      } catch (failure) {
        console.error("[cron/connections]", workspaceId, row.platform, failure);
        results.push({ workspace: workspaceId, platform: row.platform, result: "failed", error: failure instanceof Error ? failure.message.slice(0, 200) : "failed" });
      }
    }

    const toTell = outcomes.filter((outcome) => outcome.alert);
    if (toTell.length === 0 || !emailReady()) continue;
    try {
      const emailed = await tellWorkspace(admin, workspaceId, toTell);
      if (emailed) for (const outcome of toTell) await markAlerted(admin, workspaceId, outcome);
      for (const item of results) if (item.workspace === workspaceId && toTell.some((outcome) => outcome.platform === item.platform)) item.emailed = emailed;
    } catch (failure) {
      console.error("[cron/connections] email", workspaceId, failure);
    }
  }

  return { checked: results.length, results };
}

/** Emails the workspace's owners and editors. True when it went out. */
async function tellWorkspace(admin: SupabaseClient, workspaceId: string, outcomes: CheckOutcome[]): Promise<boolean> {
  const [{ data: workspace }, { data: members }] = await Promise.all([
    admin.from("workspaces").select("name").eq("id", workspaceId).maybeSingle(),
    admin.from("workspace_members").select("user_id, role").eq("workspace_id", workspaceId).in("role", ["owner", "editor"]),
  ]);
  const emails: string[] = [];
  for (const member of (members ?? []) as { user_id: string }[]) {
    const { data } = await admin.auth.admin.getUserById(member.user_id);
    if (data.user?.email) emails.push(data.user.email);
  }
  if (emails.length === 0) return false;
  const content = alertEmail(
    (workspace as { name?: string } | null)?.name ?? "Your workspace",
    outcomes.map((outcome) => ({ platform: PLATFORM_NAMES[outcome.platform].short, health: outcome.health })),
    siteUrl(),
  );
  const sent = await sendEmail({ to: emails.slice(0, 10), ...content });
  if (!sent.sent) console.error("[cron/connections] email not sent:", sent.error);
  return sent.sent;
}
