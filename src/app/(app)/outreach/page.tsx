import type { Metadata } from "next";
import { after } from "next/server";
import { Icon } from "@/components/icon";
import { OutreachTool, type OutreachToolProps } from "@/components/outreach/outreach-tool";
import { PageHeader } from "@/components/primitives";
import { getKnowledge } from "@/lib/data/knowledge";
import { getSettings, loadOutreach } from "@/lib/data/outreach";
import { getViewer } from "@/lib/data/viewer";
import { DB_UPDATE_NEEDED } from "@/lib/db-update";
import { integrationStatus, showExamples } from "@/lib/env";
import { refreshRepliesIfStale } from "@/lib/agent/run";
import { outreachConnections, recentStats } from "@/lib/outreach/connection";
import { hasVersionB } from "@/lib/outreach/checks";
import { InstantlyError, versionStats } from "@/lib/outreach/instantly";
import { hubspotState } from "@/lib/sales/hubspot-auth";
import { SAMPLE_MAILBOXES, SAMPLE_SETTINGS, sampleCampaigns, sampleDraft } from "@/lib/outreach/samples";
import type { CampaignStatus } from "@/lib/outreach/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NeedsBusiness } from "@/components/needs-business";

export const metadata: Metadata = { title: "Outreach" };

/** Instantly's campaign states, as ours. Anything else keeps what Merismos last knew. */
const FROM_INSTANTLY: Record<number, CampaignStatus> = { 1: "sending", 2: "paused", 3: "finished", 4: "sending" };

export default async function OutreachPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  if (viewer.mode === "live" && !workspace && !showExamples(true)) return <NeedsBusiness title="Outreach" description="Email the people most likely to buy, from your own mailboxes. Nothing is sent until you say yes." />;
  const aiReady = integrationStatus().ai;
  let props: OutreachToolProps;
  let setupNeeded = false;

  const supabase = workspace ? await createSupabaseServerClient() : null;
  if (workspace && supabase) {
    const [connections, settings, outreach, knowledge, hubspot] = await Promise.all([
      outreachConnections(supabase, workspace.id),
      getSettings(supabase, workspace.id),
      loadOutreach(supabase, workspace.id),
      getKnowledge(workspace.id).catch(() => null),
      hubspotState(supabase, workspace.id).catch(() => ({ state: "not-set-up" as const })),
    ]);
    // Replies not read for a while are read after the page is sent, by the agent's rules.
    after(() => refreshRepliesIfStale(workspace));
    setupNeeded = settings.setupNeeded || outreach.setupNeeded;

    let statsError: string | null = null;
    let campaigns = outreach.campaigns;
    const started = campaigns.filter((campaign) => campaign.instantlyId && campaign.status !== "failed");
    if (connections.instantlyKey && started.length) {
      try {
        const stats = await recentStats(workspace.id, connections.instantlyKey, started.map((campaign) => campaign.instantlyId!));
        campaigns = campaigns.map((campaign) => {
          const found = campaign.instantlyId ? stats.get(campaign.instantlyId) : undefined;
          if (!found) return campaign;
          const { status, ...numbers } = found;
          return { ...campaign, stats: numbers, status: FROM_INSTANTLY[status] ?? campaign.status };
        });
      } catch (error) {
        if (!(error instanceof InstantlyError)) throw error;
        statsError = error.message;
      }
      // Version A against B, for campaigns testing two first emails.
      const tested = campaigns.filter((campaign) => campaign.instantlyId && hasVersionB(campaign.emails[0])).slice(0, 5);
      const versions = await Promise.all(tested.map((campaign) => versionStats(connections.instantlyKey!, campaign.instantlyId!).catch(() => null)));
      campaigns = campaigns.map((campaign) => {
        const at = tested.indexOf(campaign);
        return at >= 0 && versions[at]?.length ? { ...campaign, versions: versions[at] } : campaign;
      });
    }

    props = {
      live: true,
      aiReady,
      instantly: connections.instantly,
      apollo: connections.apollo,
      calcom: connections.calcom,
      hubspot: hubspot.state === "connected" || hubspot.state === "service-key",
      settings: settings.settings,
      draft: outreach.draft,
      campaigns,
      company: knowledge?.twin.companyName ?? workspace.name,
      ownDomain: workspace.domain ?? "",
      buyer: knowledge?.twin.primaryBuyer ?? "",
      statsError,
    };
  } else {
    props = {
      live: false,
      aiReady,
      instantly: { state: "connected", mailboxes: SAMPLE_MAILBOXES, error: null },
      apollo: { state: "connected" },
      calcom: { state: "connected" },
      hubspot: true,
      settings: SAMPLE_SETTINGS,
      draft: sampleDraft(),
      campaigns: sampleCampaigns(),
      company: "Example Co",
      ownDomain: "example.com",
      buyer: "Owners of small agencies who chase late invoices",
      statsError: null,
    };
  }

  return (
    <div className="page research-page outreach-page">
      <PageHeader title="Outreach" description="Email the people most likely to buy, from your own mailboxes. Nothing is sent until you say yes." />
      {!props.live ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>This is an example.</strong> {viewer.mode === "live" ? "Finish Your business first (from your website or a few answers), then connect your own Instantly." : "Sign in, then connect your own Instantly to send for real."}</span></div>
      ) : null}
      {setupNeeded ? <div className="inline-notice strong" role="alert"><Icon name="alert" size={15} /><span>{DB_UPDATE_NEEDED}</span></div> : null}
      <OutreachTool {...props} />
    </div>
  );
}
