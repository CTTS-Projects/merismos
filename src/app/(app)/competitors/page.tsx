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
      <PageHeader
        eyebrow="Competitor research"
        title="How rivals position themselves."
        description="Read from each competitor's own website: what they promise, who they sell to, the proof they use and what they leave unsaid. Competitor ads from Meta's Ad Library arrive in Phase 3."
      />
      <CompetitorTool initial={run?.result ?? null} saved={saved} live={integrationStatus().anthropic} />
    </div>
  );
}
