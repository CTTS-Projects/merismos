import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { TrackingTool } from "@/components/research/tracking-tool";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import type { TrackingResult } from "@/lib/research/types";

export const metadata: Metadata = { title: "Tracking" };

export default async function TrackingPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const run = workspace ? await latestRun<TrackingResult>(workspace.id, "tracking") : null;
  return (
    <div className="page research-page">
      <PageHeader
        eyebrow="Conversion tracking"
        title="Can you trust your numbers?"
        description="Most accounts send duplicate conversions or miss some entirely, so ad platforms learn from wrong data. This finds the tags on your site, what's missing and what's counted twice."
      />
      <TrackingTool initial={run?.result ?? null} defaultUrl={run?.result.url ?? workspace?.domain ?? ""} />
    </div>
  );
}
