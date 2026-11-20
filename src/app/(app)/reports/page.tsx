import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { ReportsTool } from "@/components/research/reports-tool";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import type { WeeklyReport } from "@/lib/research/types";

export const metadata: Metadata = { title: "Weekly summary" };

export default async function ReportsPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const run = workspace ? await latestRun<WeeklyReport>(workspace.id, "report") : null;
  return (
    <div className="page research-page">
      <PageHeader icon="fileText"
        eyebrow="Step 6 of 6"
        title="Your weekly summary."
        description="What changed this week, and one thing to try next."
      />
      <ReportsTool initial={run?.result ?? null} slackReady={integrationStatus().slack} />
    </div>
  );
}
