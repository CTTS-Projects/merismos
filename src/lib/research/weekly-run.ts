import type { SupabaseClient } from "@supabase/supabase-js";
import { channelsForDelivery } from "@/lib/data/report-channels";
import { completeRun, startRun } from "@/lib/data/research-store";
import { deliverAll } from "@/lib/delivery/send";
import { integrationStatus } from "@/lib/env";
import { composeReport, weekOf, writeHeadline } from "@/lib/research/report";
import { gatherReportInputs } from "@/lib/research/report-inputs";
import type { WeeklyReport } from "@/lib/research/types";
import { siteUrl } from "@/lib/site";

export type WeeklyRunResult = { workspace: string; saved: boolean; sent: number; failed: number; error?: string };

/**
 * Writes every workspace's weekly summary, saves it and sends it wherever
 * that workspace chose (email, Slack, Teams, Google Chat). Runs on Mondays
 * from the daily job (src/app/api/cron/daily).
 */
export async function runWeeklyReports(admin: SupabaseClient): Promise<{ weekOf: string; results: WeeklyRunResult[] }> {
  const { data: workspaces, error } = await admin.from("workspaces").select("id, name").limit(100);
  if (error) throw new Error(error.message);

  const results: WeeklyRunResult[] = [];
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
  return { weekOf: weekOf(), results };
}
