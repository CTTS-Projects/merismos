import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { CompetitorTool } from "@/components/research/competitor-research";
import { getInputs, latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import type { CompetitorResearch } from "@/lib/research/types";

export const metadata: Metadata = { title: "Competitors" };

export default async function CompetitorsPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const [run, saved] = workspace ? await Promise.all([latestRun<CompetitorResearch>(workspace.id, "competitors"), getInputs(workspace.id, "competitors")]) : [null, []];
  return (
    <div className="page research-page">
      <PageHeader icon="crosshair"
        eyebrow="Step 3 of 6"
        title="Your competitors."
        description="See how your competitors sell themselves, and where you can stand out."
      />
      <CompetitorTool initial={run?.result ?? null} saved={saved} live={integrationStatus().ai} />
    </div>
  );
}
