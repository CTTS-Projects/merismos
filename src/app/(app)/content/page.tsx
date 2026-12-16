import type { Metadata } from "next";
import { ContentTool } from "@/components/growth/content-tool";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { getInputs, latestRun, recentRuns } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { sampleContent } from "@/lib/growth/samples";
import { latestMade } from "@/lib/growth/like-rules";
import type { ContentResearch, LikeThisResult } from "@/lib/growth/types";
import type { CompetitorResearch } from "@/lib/research/types";

export const metadata: Metadata = { title: "Content" };

export default async function ContentPage() {
  const viewer = await getViewer();
  const live = viewer.mode === "live" && Boolean(viewer.workspace) && integrationStatus().ai;
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const [saved, compared, listed, likes] = workspace
    ? await Promise.all([
        latestRun<ContentResearch>(workspace.id, "content").catch(() => null),
        latestRun<CompetitorResearch>(workspace.id, "competitors").catch(() => null),
        getInputs(workspace.id, "competitors").catch(() => [] as string[]),
        recentRuns<LikeThisResult>(workspace.id, "content_like", 30).catch(() => null),
      ])
    : [null, null, [] as string[], null];
  // Every competitor Merismos knows about: compared ones by name, plus any saved addresses.
  const comparedNames = compared?.result.competitors.filter((item) => !item.error).map((item) => `${item.name} (${item.domain})`) ?? [];
  const comparedDomains = new Set(compared?.result.competitors.map((item) => item.domain) ?? []);
  const known = workspace ? [...comparedNames, ...listed.filter((domain) => !comparedDomains.has(domain))] : ["Rival One (rival-one.example)", "Rival Two (rival-two.example)"];

  return (
    <div className="page research-page">
      <PageHeader title="Content" description="What's working in your market right now, and content made for you from it." />
      {viewer.mode !== "live" ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>This is an example.</strong> Sign in to find what&rsquo;s trending for your own business.</span></div>
      ) : null}
      <ContentTool initial={saved?.result ?? (viewer.mode === "live" ? null : sampleContent())} live={live} known={known} made={latestMade(likes ?? [], saved?.result.saved?.runId ?? null)} />
    </div>
  );
}
