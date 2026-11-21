import { timingSafeEqual } from "node:crypto";
import { integrationStatus } from "@/lib/env";
import { channelsForDelivery } from "@/lib/data/report-channels";
import { completeRun, startRun } from "@/lib/data/research-store";
import { deliverAll } from "@/lib/delivery/send";
import { composeReport, weekOf, writeHeadline } from "@/lib/research/report";
import { siteUrl } from "@/lib/site";
import { gatherReportInputs } from "@/lib/research/report-inputs";
import type { WeeklyReport } from "@/lib/research/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return Boolean(secret) && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/**
 * GET /api/cron/weekly → writes every workspace's weekly summary, saves it and
 * sends it wherever that workspace chose (email, Slack, Teams, Google Chat). Vercel Cron calls it on Mondays (vercel.json) with
 * "Authorization: Bearer $CRON_SECRET".
 */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET?.trim()) return Response.json({ error: "Set CRON_SECRET to turn on the Monday report." }, { status: 503 });
  if (!authorised(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const admin = createSupabaseAdminClient();
  if (!admin) return Response.json({ error: "The Monday report needs SUPABASE_SECRET_KEY." }, { status: 503 });

  const { data: workspaces, error } = await admin.from("workspaces").select("id, name").limit(100);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const results: { workspace: string; saved: boolean; sent: number; failed: number; error?: string }[] = [];
  for (const workspace of workspaces ?? []) {
    try {
      const composed = composeReport(await gatherReportInputs(workspace.id, admin));
      const written = integrationStatus().ai ? await writeHeadline(composed.sections, composed) : composed;
      const report: WeeklyReport = {
        mode: "live",
        createdAt: new Date().toISOString(),
        saved: null,
        usage: "usage" in written ? written.usage : undefined,
        weekOf: weekOf(),
        headline: written.headline,
        sections: composed.sections,
        nextTest: written.nextTest,
        slack: null,
      };
      report.deliveries = await deliverAll(await channelsForDelivery(admin, workspace.id), report, siteUrl());
      const runId = await startRun(admin, workspace.id, "report", { scheduled: true });
      await completeRun(admin, workspace.id, runId, "report", report, report.usage);
      const sent = report.deliveries.filter((delivery) => delivery.sent).length;
      results.push({ workspace: workspace.name, saved: true, sent, failed: report.deliveries.length - sent });
    } catch (failure) {
      console.error("[cron/weekly]", workspace.id, failure);
      results.push({ workspace: workspace.name, saved: false, sent: 0, failed: 0, error: failure instanceof Error ? failure.message : "failed" });
    }
  }
  return Response.json({ weekOf: weekOf(), results });
}
