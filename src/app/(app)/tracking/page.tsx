import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { TrackingTool } from "@/components/research/tracking-tool";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import type { TrackingResult } from "@/lib/research/types";

export const metadata: Metadata = { title: "Website check" };

export default async function TrackingPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const run = workspace ? await latestRun<TrackingResult>(workspace.id, "tracking") : null;
  return (
    <div className="page research-page">
      <PageHeader
        title="Website check"
        description="Make sure your website counts visits and sign-ups correctly."
      />
      <TrackingTool initial={run?.result ?? null} defaultUrl={run?.result.url ?? workspace?.domain ?? ""} />
    </div>
  );
}
