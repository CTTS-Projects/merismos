import { z } from "zod";
import { StoreError } from "@/lib/data/analysis-store";
import { getKnowledge } from "@/lib/data/knowledge";
import { completeRun, latestRun, recentRuns, startRun } from "@/lib/data/research-store";
import { integrationStatus, slackWebhookUrl } from "@/lib/env";
import { composeReport, postToSlack, weekOf, writeHeadline, type ReportInputs } from "@/lib/research/report";
import { routeContext } from "@/lib/research/route-context";
import { sampleCompetitors, sampleCustomers, sampleVisibility } from "@/lib/research/samples";
import type { CompetitorResearch, CustomerResearch, TrackingResult, VisibilityResult, WeeklyReport } from "@/lib/research/types";

export const maxDuration = 60;

const requestSchema = z.object({ sendToSlack: z.boolean().default(false) });

/** POST /api/reports → WeeklyReport built from the newest stored runs, optionally posted to Slack. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  const sendToSlack = parsed.success ? parsed.data.sendToSlack : false;
  const context = await routeContext();
  if (context instanceof Response) return context;

  let inputs: ReportInputs;
  if (context.saved) {
    const workspaceId = context.workspace.id;
    const [knowledge, visibilityRuns, customers, competitors, tracking] = await Promise.all([
      getKnowledge(workspaceId),
      recentRuns<VisibilityResult>(workspaceId, "visibility", 2),
      latestRun<CustomerResearch>(workspaceId, "customers"),
      latestRun<CompetitorResearch>(workspaceId, "competitors"),
      latestRun<TrackingResult>(workspaceId, "tracking"),
    ]);
    inputs = {
      knowledge,
      visibility: visibilityRuns?.[0]?.result ?? null,
      previousVisibility: visibilityRuns?.[1]?.result ?? null,
      customers: customers?.result ?? null,
      competitors: competitors?.result ?? null,
      tracking: tracking?.result ?? null,
    };
  } else {
    inputs = { knowledge: null, visibility: sampleVisibility(), previousVisibility: null, customers: sampleCustomers(), competitors: sampleCompetitors(), tracking: null };
  }

  const composed = composeReport(inputs);
  const written = integrationStatus().anthropic ? await writeHeadline(composed.sections, composed) : composed;
  const report: WeeklyReport = {
    mode: context.saved ? "live" : "development",
    createdAt: new Date().toISOString(),
    saved: null,
    usage: "usage" in written ? written.usage : undefined,
    weekOf: weekOf(),
    headline: written.headline,
    sections: composed.sections,
    nextTest: written.nextTest,
    slack: null,
  };

  if (sendToSlack) {
    const webhook = slackWebhookUrl();
    report.slack = webhook ? await postToSlack(webhook, report) : { sent: false, error: "Add SLACK_WEBHOOK_URL to send reports to Slack." };
  }

  if (context.saved) {
    try {
      const runId = await startRun(context.supabase, context.workspace.id, "report", { sendToSlack });
      await completeRun(context.supabase, context.workspace.id, runId, "report", report, report.usage);
      report.saved = { runId };
    } catch (error) {
      report.saveNote = error instanceof StoreError ? error.message : "Couldn't save the report.";
    }
  } else report.saveNote = context.note;

  return Response.json(report);
}
