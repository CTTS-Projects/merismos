import type { Metadata } from "next";
import { ContentTool } from "@/components/growth/content-tool";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { sampleContent } from "@/lib/growth/samples";
import type { ContentResearch } from "@/lib/growth/types";

export const metadata: Metadata = { title: "Content" };

export default async function ContentPage() {
  const viewer = await getViewer();
  const live = viewer.mode === "live" && Boolean(viewer.workspace) && integrationStatus().ai;
  const saved = viewer.mode === "live" && viewer.workspace ? await latestRun<ContentResearch>(viewer.workspace.id, "content").catch(() => null) : null;

  return (
    <div className="page research-page">
      <PageHeader title="Content" description="What's working in your market right now, and content made for you from it." />
      {viewer.mode !== "live" ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>This is an example.</strong> Sign in to find what&rsquo;s trending for your own business.</span></div>
      ) : null}
      <ContentTool initial={saved?.result ?? (viewer.mode === "live" ? null : sampleContent())} live={live} />
    </div>
  );
}
