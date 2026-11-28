import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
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
      {workspace && !workspace.domain && !run ? (
        <div className="inline-notice" role="status">
          <Icon name="checkCircle" size={15} />
          <span><strong>No website yet, so you can skip this step.</strong> Come back when you have one. <Link href="/reports">Go to step 6: Weekly summary</Link></span>
        </div>
      ) : null}
      <TrackingTool initial={run?.result ?? null} defaultUrl={run?.result.url ?? workspace?.domain ?? ""} />
    </div>
  );
}
