import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { CompetitorAdsTool } from "@/components/research/competitor-ads";
import { CompetitorTool } from "@/components/research/competitor-research";
import { getConnection } from "@/lib/data/connections";
import { getInputs, latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import type { CompetitorAdsResult } from "@/lib/research/competitor-ads-rules";
import type { CompetitorResearch } from "@/lib/research/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import comparisonSheets from "./comparison-sheets.webp";

export const metadata: Metadata = { title: "Competitors" };

export default async function CompetitorsPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const supabase = await createSupabaseServerClient();
  const [run, saved, adsRun, meta] = workspace
    ? await Promise.all([
        latestRun<CompetitorResearch>(workspace.id, "competitors"),
        getInputs(workspace.id, "competitors"),
        // Before migration 0014 there are no saved ad look-ups; the card still works.
        latestRun<CompetitorAdsResult>(workspace.id, "competitor_ads").catch(() => null),
        supabase ? getConnection(supabase, workspace.id, "meta").catch(() => null) : null,
      ])
    : [null, [], null, null];
  return (
    <div className="page research-page">
      <PageHeader
        title="Competitors"
        icon="crosshair"
        artwork={comparisonSheets}
      />
      <CompetitorTool initial={run?.result ?? null} saved={saved} live={integrationStatus().ai} />
      <CompetitorAdsTool
        initial={adsRun?.result ?? null}
        live={integrationStatus().ai && Boolean(workspace)}
        hasCompetitors={Boolean(run?.result.competitors.length) || !workspace}
        metaConnected={Boolean(meta?.connection && meta.connection.status !== "expired")}
      />
    </div>
  );
}
