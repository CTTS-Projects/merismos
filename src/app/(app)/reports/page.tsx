import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { ReportsTool } from "@/components/research/reports-tool";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import type { WeeklyReport } from "@/lib/research/types";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const run = workspace ? await latestRun<WeeklyReport>(workspace.id, "report") : null;
  return (
    <div className="page research-page">
      <PageHeader
        eyebrow="Weekly report"
        title="What changed, and what to test next."
        description="A Monday summary of last week against the week before, posted to Slack, with one recommended next test."
      />
      <ReportsTool initial={run?.result ?? null} slackReady={integrationStatus().slack} />
    </div>
  );
}
