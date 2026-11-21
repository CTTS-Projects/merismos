import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { ReportChannels } from "@/components/research/report-channels";
import { ReportsTool } from "@/components/research/reports-tool";
import { listChannels, type ReportChannel } from "@/lib/data/report-channels";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { emailReady } from "@/lib/delivery/email";
import type { WeeklyReport } from "@/lib/research/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Weekly summary" };

export default async function ReportsPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const run = workspace ? await latestRun<WeeklyReport>(workspace.id, "report") : null;
  const supabase = workspace ? await createSupabaseServerClient() : null;
  let channels: ReportChannel[] = [];
  let setupNeeded = false;
  if (workspace && supabase) ({ channels, setupNeeded } = await listChannels(supabase, workspace.id));
  return (
    <div className="page research-page">
      <PageHeader icon="fileText"
        eyebrow="Step 6 of 6"
        title="Your weekly summary."
        description="What changed this week, and one thing to try next."
      />
      <ReportsTool initial={run?.result ?? null} destinations={channels.length} />
      <ReportChannels channels={channels} setupNeeded={setupNeeded} live={Boolean(workspace)} emailReady={emailReady()} />
    </div>
  );
}
