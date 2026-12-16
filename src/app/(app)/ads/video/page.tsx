import type { Metadata } from "next";
import Link from "next/link";
import { VideoMaker } from "@/components/ads/video-maker";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { contrast, readableOn } from "@/lib/brand/rules";
import { getBrandKit } from "@/lib/brand/store";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { VideoScriptsResult } from "@/lib/video/write";

export const metadata: Metadata = { title: "Video ads" };

export default async function VideoAdsPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  // Before migration 0015 there are no saved scripts; the page still works.
  const run = workspace ? await latestRun<VideoScriptsResult>(workspace.id, "video_scripts").catch(() => null) : null;
  const supabase = workspace ? await createSupabaseServerClient() : null;
  const kit = workspace && supabase ? await getBrandKit(supabase, workspace.id) : null;
  const brandLook = kit ? { background: kit.colours.primary, text: readableOn(kit.colours.primary, kit.colours), accent: contrast(kit.colours.accent, kit.colours.primary) >= 1.5 ? kit.colours.accent : readableOn(kit.colours.primary, kit.colours) } : null;
  const status = integrationStatus();
  return (
    <div className="page research-page video-page">
      <Link href="/ads" className="back-link"><Icon name="arrowLeft" size={15} />Ads</Link>
      <PageHeader title="Video ads" description="Short videos with words on screen, from facts you approved. Made in your browser, ready to upload." />
      <VideoMaker initial={run?.result ?? null} live={status.ai && Boolean(workspace)} voice={status.voice} brandLook={brandLook} />
    </div>
  );
}
