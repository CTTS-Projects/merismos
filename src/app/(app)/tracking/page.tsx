import type { Metadata } from "next";
import Link from "next/link";
import { ConversionsCard, type ConversionsView, type EventRow } from "@/components/conversions-card";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { TrackingTool } from "@/components/research/tracking-tool";
import { latestRun } from "@/lib/data/research-store";
import { getViewer, isMissingSchema } from "@/lib/data/viewer";
import type { TrackingResult } from "@/lib/research/types";
import { siteUrl } from "@/lib/site";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Website check" };

export default async function TrackingPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const supabase = await createSupabaseServerClient();
  const [run, conversions] = workspace
    ? await Promise.all([latestRun<TrackingResult>(workspace.id, "tracking"), supabase ? loadConversions(supabase, workspace.id) : null])
    : [null, null];
  return (
    <div className="page research-page">
      <PageHeader
        title="Website check"
        icon="activity"
        description="Check how your site tracks visits and sign-ups."
      />
      {workspace && !workspace.domain && !run ? (
        <div className="inline-notice" role="status">
          <Icon name="checkCircle" size={15} />
          <span><strong>No website yet, so you can skip this step.</strong> Come back when you have one. <Link href="/reports">Go to step 6: Weekly summary</Link></span>
        </div>
      ) : null}
      <TrackingTool initial={run?.result ?? null} defaultUrl={run?.result.url ?? workspace?.domain ?? ""} />
      {conversions ? <ConversionsCard initial={conversions.view} events={conversions.events} appUrl={siteUrl()} ready={conversions.ready} /> : null}
    </div>
  );
}

/** What the owner may see of the settings (never the tokens), and the last 20 events. */
async function loadConversions(supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>, workspaceId: string): Promise<{ view: ConversionsView; events: EventRow[]; ready: boolean }> {
  const [settings, events] = await Promise.all([
    supabase.from("conversion_settings").select("meta_pixel, meta_token_hint, tiktok_pixel, tiktok_token_hint, site_key_hint, send_page_leads").eq("workspace_id", workspaceId).maybeSingle(),
    supabase.from("conversion_events").select("id, created_at, event_name, source, value, currency, sent").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(20),
  ]);
  const row = settings.data;
  return {
    ready: !isMissingSchema(settings.error),
    view: {
      metaPixel: row?.meta_pixel ?? "",
      metaTokenHint: row?.meta_token_hint ?? null,
      tiktokPixel: row?.tiktok_pixel ?? "",
      tiktokTokenHint: row?.tiktok_token_hint ?? null,
      siteKeyHint: row?.site_key_hint ?? null,
      sendPageLeads: row?.send_page_leads ?? true,
    },
    events: (events.data ?? []).map((event) => ({ id: event.id, createdAt: event.created_at, name: event.event_name, source: event.source, value: event.value === null ? null : Number(event.value), currency: event.currency, sent: (event.sent ?? {}) as Record<string, string> })),
  };
}
