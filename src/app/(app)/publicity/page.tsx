import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { PublicityTool, type MediaKitState } from "@/components/publicity/publicity-tool";
import { getBrandKit } from "@/lib/brand/store";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus, showExamples } from "@/lib/env";
import { EMPTY_MEDIA_KIT, type MediaKitContent, type MediaListResult, type PressReleaseResult } from "@/lib/publicity/rules";
import { sampleMediaList, samplePressRelease } from "@/lib/publicity/samples";
import { twinContext } from "@/lib/research/route-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NeedsBusiness } from "@/components/needs-business";

export const metadata: Metadata = { title: "Publicity" };

export default async function PublicityPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  if (viewer.mode === "live" && !workspace && !showExamples(true)) return <NeedsBusiness title="Publicity" description="A press release from your news, journalists who cover your market, and a media kit page." />;
  const aiReady = integrationStatus().ai;

  if (!workspace) {
    return (
      <div className="page research-page">
        <PageHeader title="Publicity" description="A press release from your news, journalists who cover your market with a pitch for each, and a media kit page to send them to." />
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>This is an example.</strong> Sign in to write your own.</span></div>
        <PublicityTool initialRelease={samplePressRelease()} initialList={sampleMediaList()} kit={null} defaults={{ ...EMPTY_MEDIA_KIT, oneLiner: "Brand design for small businesses, from logo to launch." }} approvedClaims={[]} live={false} aiReady={aiReady} hasLogo={false} contactEmail="" />
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const [release, list, twin, kitRow, brand] = await Promise.all([
    latestRun<PressReleaseResult>(workspace.id, "press_release").catch(() => null),
    latestRun<MediaListResult>(workspace.id, "media_list").catch(() => null),
    twinContext(workspace),
    supabase ? supabase.from("media_kits").select("slug, published, content").eq("workspace_id", workspace.id).maybeSingle().then(({ data }) => data, () => null) : Promise.resolve(null),
    supabase ? getBrandKit(supabase, workspace.id).catch(() => null) : Promise.resolve(null),
  ]);
  const kit: MediaKitState = kitRow ? { slug: kitRow.slug as string, published: Boolean(kitRow.published), content: { ...EMPTY_MEDIA_KIT, ...((kitRow.content as Partial<MediaKitContent>) ?? {}) } } : null;
  const email = viewer.mode === "live" ? viewer.user.email : "";
  const defaults: MediaKitContent = { ...EMPTY_MEDIA_KIT, oneLiner: (twin.summary.split(/(?<=\.)\s/)[0] ?? "").slice(0, 160), about: twin.summary.slice(0, 1200), contact: { name: "", email } };

  return (
    <div className="page research-page">
      <PageHeader title="Publicity" description="A press release from your news, journalists who cover your market with a pitch for each, and a media kit page to send them to." />
      <PublicityTool initialRelease={release?.result ?? null} initialList={list?.result ?? null} kit={kit} defaults={defaults} approvedClaims={twin.approvedClaims} live aiReady={aiReady} hasLogo={Boolean(brand?.logo)} contactEmail={email} />
    </div>
  );
}
