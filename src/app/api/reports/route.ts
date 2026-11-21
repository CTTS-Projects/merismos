import { z } from "zod";
import { StoreError } from "@/lib/data/analysis-store";
import { completeRun, startRun } from "@/lib/data/research-store";
import { channelsForDelivery } from "@/lib/data/report-channels";
import { deliverAll } from "@/lib/delivery/send";
import { integrationStatus } from "@/lib/env";
import { composeReport, weekOf, writeHeadline, type ReportInputs } from "@/lib/research/report";
import { siteUrl } from "@/lib/site";
import { gatherReportInputs } from "@/lib/research/report-inputs";
import { routeContext } from "@/lib/research/route-context";
import { sampleCompetitors, sampleCustomers, sampleVisibility } from "@/lib/research/samples";
import type { WeeklyReport } from "@/lib/research/types";

export const maxDuration = 60;

const requestSchema = z.object({ send: z.boolean().optional(), sendToSlack: z.boolean().optional() });

/** POST /api/reports → WeeklyReport built from the newest stored runs, optionally sent to the workspace's chosen places. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  const send = parsed.success ? (parsed.data.send ?? parsed.data.sendToSlack ?? false) : false;
  const context = await routeContext();
  if (context instanceof Response) return context;

  let inputs: ReportInputs;
  if (context.saved) {
    inputs = await gatherReportInputs(context.workspace.id, context.supabase);
  } else {
    inputs = { knowledge: null, visibility: sampleVisibility(), previousVisibility: null, customers: sampleCustomers(), competitors: sampleCompetitors(), tracking: null };
  }

  const composed = composeReport(inputs);
  const written = integrationStatus().ai ? await writeHeadline(composed.sections, composed) : composed;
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

  if (send) {
    const channels = context.saved ? await channelsForDelivery(context.supabase, context.workspace.id) : [];
    if (channels.length) report.deliveries = await deliverAll(channels, report, siteUrl());
    else report.deliveryNote = "Nothing was sent: choose where the summary goes first, below.";
  }

  if (context.saved) {
    try {
      const runId = await startRun(context.supabase, context.workspace.id, "report", { send });
      await completeRun(context.supabase, context.workspace.id, runId, "report", report, report.usage);
      report.saved = { runId };
    } catch (error) {
      report.saveNote = error instanceof StoreError ? error.message : "Couldn't save the report.";
    }
  } else report.saveNote = context.note;

  return Response.json(report);
}
