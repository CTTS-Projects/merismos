import type { Metadata } from "next";
import Link from "next/link";
import { chooseAdAccount, disconnectAds, disconnectHubspot } from "@/app/actions/ads";
import { AdDraftsTool } from "@/components/ads/ad-drafts";
import { ConnectLink } from "@/components/ads/connect-link";
import { ConnectReturn } from "@/components/ads/connect-return";
import { FixButton } from "@/components/ads/fix-button";
import { ReviseDrafts } from "@/components/ads/revise-drafts";
import { TrendChart } from "@/components/charts/trend-chart";
import { Icon } from "@/components/icon";
import { PendingButton } from "@/components/pending-button";
import { PageHeader } from "@/components/primitives";
import { adsState, LIVE_PLATFORMS, moneyFormatter, PLATFORM_NAMES, platformReady, type AdsState, type LiveAdPlatform } from "@/lib/ads/check";
import { decideCampaigns, VERDICT_LABELS, type Decision } from "@/lib/ads/decisions";
import { dashed } from "@/lib/ads/google";
import { metaSetupMessage } from "@/lib/ads/meta-config";
import { dayMonth, endingSoon } from "@/lib/connect/health-rules";
import { sampleAdsCheck } from "@/lib/ads/samples";
import type { AdDrafts, AdsCheck, Campaign } from "@/lib/ads/types";
import { connectionSummaries, type ConnectionSummary } from "@/lib/data/connections";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { DB_UPDATE_NEEDED } from "@/lib/db-update";
import { integrationStatus } from "@/lib/env";
import { hubspotState, type HubSpotState } from "@/lib/sales/hubspot-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ShowMore } from "@/components/show-more";

export const metadata: Metadata = { title: "Ads" };

const SETUP_KEYS: Record<Exclude<LiveAdPlatform, "meta">, string> = {
  google: "GOOGLE_ADS_CLIENT_ID and GOOGLE_ADS_CLIENT_SECRET",
  tiktok: "TIKTOK_APP_ID and TIKTOK_APP_SECRET",
  x: "X_ADS_CONSUMER_KEY and X_ADS_CONSUMER_SECRET",
  linkedin: "LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET",
  microsoft: "MICROSOFT_ADS_CLIENT_ID, MICROSOFT_ADS_CLIENT_SECRET and MICROSOFT_ADS_DEVELOPER_TOKEN",
};

const RECONNECT_WHY: Record<LiveAdPlatform, string> = {
  meta: "This happens every couple of months, or after a password change.",
  google: "While Google's approval is pending this happens every 7 days.",
  tiktok: "This happens if access was removed in TikTok.",
  x: "This happens if access was removed in X, or after a password change.",
  linkedin: "LinkedIn asks again every 60 days, or after access was removed.",
  microsoft: "This happens if access was removed in Microsoft, or after a password change.",
};

const NO_DAILY_BUDGET: Record<LiveAdPlatform, string> = { meta: "Set per ad set", google: "Shared", tiktok: "Set per ad group", x: "Total only", linkedin: "Total only", microsoft: "Shared or total" };

type Params = Promise<Record<string, string | string[] | undefined>>;

export default async function AdsPage({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const viewer = await getViewer();
  const aiLive = integrationStatus().ai;
  // Every platform is always listed at the top; Facebook is the default.
  const platform: LiveAdPlatform = (viewer.mode === "live" && LIVE_PLATFORMS.find((item) => item === params.tab)) || "meta";
  const name = PLATFORM_NAMES[platform];

  let state: AdsState | { state: "sample" } | { state: "no-workspace" };
  let drafts: AdDrafts | null = null;
  let hubspot: HubSpotState | null = null;
  let connected: Awaited<ReturnType<typeof connectionSummaries>> = {};
  if (viewer.mode !== "live") state = { state: "sample" };
  else if (!viewer.workspace) state = { state: "no-workspace" };
  else {
    const supabase = await createSupabaseServerClient();
    state = supabase ? await adsState(supabase, viewer.workspace.id, platform) : { state: "sample" };
    hubspot = supabase ? await hubspotState(supabase, viewer.workspace.id) : null;
    connected = supabase ? await connectionSummaries(supabase, viewer.workspace.id) : {};
    drafts = (await latestRun<AdDrafts>(viewer.workspace.id, "ad_drafts"))?.result ?? null;
  }
  const strip = LIVE_PLATFORMS.map((item) => platformStatus(item, viewer.mode === "live" ? connected[item] : item === "meta" ? "sample" : undefined, viewer.mode === "live"));

  const check = state.state === "ok" ? state.check : state.state === "sample" ? sampleAdsCheck() : null;
  const live = state.state === "ok";

  return (
    <div className="page research-page ads-page">
      <ConnectReturn />
      <PageHeader
        title="Ads"
        icon="megaphone"
        description="Review campaign costs, results, and suggested changes."
        artwork={{ src: "/workspace/ad-proofs.webp", width: 500, height: 337 }}
      />

      {state.state !== "no-workspace" ? <PlatformStrip items={strip} current={platform} live={viewer.mode === "live"} /> : null}

      <QueryNotice params={params} />

      {state.state === "sample" ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>Example numbers.</strong> Sign in and connect your ads to see your own.</span></div>
      ) : null}

      {state.state === "no-workspace" ? (
        <div className="inline-notice" role="status"><Icon name="alert" size={15} /><span>Finish <Link href="/onboarding">step 1</Link> first, so your ads have a business to belong to.</span></div>
      ) : null}

      {state.state === "not-set-up" ? (
        <ConnectCard platform={platform} title={`Connect ${name.full} ads`} body={platform === "meta" ? metaSetupMessage() : `${name.short} isn't set up yet. Add ${SETUP_KEYS[platform]} (docs/07), then restart.`} disabled />
      ) : null}

      {state.state === "needs-migration" ? (
        <div className="inline-notice strong" role="status"><Icon name="alert" size={15} /><span>{DB_UPDATE_NEEDED}</span></div>
      ) : null}

      {state.state === "not-connected" ? (
        <ConnectCard platform={platform} title={`Connect ${name.full} ads`} body={`Sign in with ${name.signIn} and pick your ad account. Merismos only changes something when you press Yes.`} />
      ) : null}

      {state.state === "expired" ? (
        <ConnectCard platform={platform} title={`Reconnect ${name.short}`} body={`${state.message} ${RECONNECT_WHY[platform]} It takes one click.`} button={`Reconnect ${name.short}`} />
      ) : null}

      {state.state === "choose-account" ? (
        <section className="card connect-card">
          <span className="icon-tile solid" aria-hidden="true"><Icon name="megaphone" size={21} /></span>
          <div>
            <h2>Which ad account is this business?</h2>
            <p>Your {name.short} login can see {state.connection.accounts.length} ad accounts.</p>
            <div className="account-choices">
              {state.connection.accounts.map((account) => (
                <form key={account.id} action={chooseAdAccount}>
                  <input type="hidden" name="platform" value={platform} />
                  <input type="hidden" name="accountId" value={account.id} />
                  <PendingButton className="button" pendingLabel="Opening account…" disabled={!account.active}>
                    {account.name} <span className="muted">· {platform === "google" ? `${dashed(account.id.split(":")[0])} · ` : platform === "meta" ? "" : platform === "microsoft" ? `${account.id.split(":")[1] ?? account.id} · ` : `${account.id} · `}{account.currency}{account.active ? "" : " · not active"}</span>
                  </PendingButton>
                </form>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {state.state === "error" ? (
        <div className="inline-notice strong" role="alert"><Icon name="alert" size={15} /><span><strong>Couldn&rsquo;t load your ads.</strong> {state.message}</span></div>
      ) : null}

      {check ? <Dashboard check={check} live={live} part="top" /> : null}

      <ShowMore hint={[check ? "Daily chart, every campaign" : null, "write new ads, video ads", state.state === "ok" || state.state === "choose-account" || state.state === "error" ? "your connection" : null, hubspot ? "HubSpot" : null].filter(Boolean).join(", ").replace(/^./, (first) => first.toUpperCase())}>
      {check ? <Dashboard check={check} live={live} part="more" /> : null}

      <Link href="/ads/video" className="card follow-link">
        <span><strong>Video ads</strong><small>Short videos with words on screen, and a voiceover if you like, from facts you approved. Ready for Reels, Stories, TikTok and the feed.</small></span>
        <Icon name="chevronRight" size={18} />
      </Link>

      {state.state !== "no-workspace" ? <AdDraftsTool initial={!drafts?.revise && (drafts?.platform === platform || (!drafts?.platform && platform === "meta")) ? drafts : null} live={aiLive && viewer.mode === "live"} platform={platform} /> : null}

      {state.state === "ok" || state.state === "choose-account" || state.state === "error" ? (
        <section className="card connection-card">
          <div>
            <strong>Connected to {name.short}</strong>
            <span className="muted">
              {state.connection.accountName ? `Ad account: ${state.connection.accountName}. ` : ""}
              {platform === "meta" && state.connection.tokenExpiresAt ? `Reconnect by ${dayMonth(state.connection.tokenExpiresAt)}. ` : ""}
              {checkedLabel(state.connection.checkedAt)}
            </span>
          </div>
          <div className="connection-actions">
            {state.connection.accounts.length > 1 && state.state !== "choose-account" ? (
              <details className="inline-details">
                <summary>Switch ad account</summary>
                <div className="account-choices">
                  {state.connection.accounts.filter((account) => account.id !== state.connection.accountId).map((account) => (
                    <form key={account.id} action={chooseAdAccount}>
                      <input type="hidden" name="platform" value={platform} />
                      <input type="hidden" name="accountId" value={account.id} />
                      <PendingButton className="button button-small" pendingLabel="Switching account…" disabled={!account.active}>{account.name}</PendingButton>
                    </form>
                  ))}
                </div>
              </details>
            ) : null}
            <form action={disconnectAds}><input type="hidden" name="platform" value={platform} /><PendingButton className="button button-small" pendingLabel="Disconnecting…">Disconnect</PendingButton></form>
          </div>
        </section>
      ) : null}

      {hubspot ? <HubSpotCard state={hubspot} /> : null}
      </ShowMore>

    </div>
  );
}

/** "Checked 3 hours ago." Merismos checks every connection each morning. */
function checkedLabel(checkedAt: string | null): string {
  if (!checkedAt) return "";
  const hours = Math.floor((Date.now() - Date.parse(checkedAt)) / 3_600_000);
  if (!Number.isFinite(hours) || hours < 0) return "";
  const ago = hours < 1 ? "less than an hour ago" : hours < 24 ? `${hours} hour${hours === 1 ? "" : "s"} ago` : `${Math.floor(hours / 24)} day${hours < 48 ? "" : "s"} ago`;
  return `Checked ${ago}; Merismos checks it every morning.`;
}

type StripItem = { platform: LiveAdPlatform; status: string; detail?: string; action?: { label: string; href: string }; tone: "done" | "act" | "quiet" };

/** One line per platform: is it connected, and the one button that gets it there. */
function platformStatus(platform: LiveAdPlatform, connection: ConnectionSummary | "sample" | undefined, live: boolean): StripItem {
  const connect = (label: string) => ({ label, href: `/api/connect/${platform}/start` });
  if (connection === "sample") return { platform, status: "Example numbers", tone: "quiet" };
  if (!platformReady(platform)) return { platform, status: "Not set up yet", detail: "Its app keys are missing", tone: "quiet" };
  if (!live) return { platform, status: "Not connected", detail: "Sign in to connect", tone: "quiet" };
  if (!connection) return { platform, status: "Not connected", action: connect("Connect"), tone: "act" };
  if (connection.status === "expired") return { platform, status: "Stopped working", detail: "Reconnect to fix it", action: connect("Reconnect"), tone: "act" };
  if (connection.problem) return { platform, status: "Needs attention", detail: "Reconnect to fix it", action: connect("Reconnect"), tone: "act" };
  if (!connection.accountChosen) return { platform, status: "Pick an ad account", tone: "act" };
  // Facebook logins run out after about two months; say so before it happens.
  if (platform === "meta" && endingSoon(connection.tokenExpiresAt)) return { platform, status: "Connected", detail: `Stops on ${dayMonth(connection.tokenExpiresAt!)}`, action: connect("Reconnect"), tone: "act" };
  return { platform, status: "Connected", detail: connection.accountName ?? undefined, tone: "done" };
}

function PlatformStrip({ items, current, live }: { items: StripItem[]; current: LiveAdPlatform; live: boolean }) {
  return (
    <nav className="platform-strip" aria-label="Ad platforms">
      {items.map((item) => {
        const label = PLATFORM_NAMES[item.platform].tab;
        const here = item.platform === current;
        return (
          <div key={item.platform} className={`platform-tile tone-${item.tone}${here ? " current" : ""}`}>
            {live ? (
              <Link className="platform-tile-name" href={item.platform === "meta" ? "/ads" : `/ads?tab=${item.platform}`} aria-current={here ? "page" : undefined}>{label}</Link>
            ) : (
              <span className="platform-tile-name">{label}</span>
            )}
            <span className="platform-tile-status">
              {item.tone === "done" ? <Icon name="check" size={14} /> : null}
              {item.status}
            </span>
            {item.detail ? <span className="platform-tile-detail">{item.detail}</span> : null}
            {item.action ? <ConnectLink className="button button-primary button-small platform-tile-action" href={item.action.href}>{item.action.label}</ConnectLink> : null}
          </div>
        );
      })}
    </nav>
  );
}

function QueryNotice({ params }: { params: Record<string, string | string[] | undefined> }) {
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : undefined);
  if (one("connected") === "meta") return <div className="inline-notice done" role="status"><Icon name="check" size={15} /><span><strong>Facebook is connected.</strong> Your numbers are below.</span></div>;
  const connected = LIVE_PLATFORMS.find((item) => item !== "meta" && item === one("connected"));
  if (connected) return <div className="inline-notice done" role="status"><Icon name="check" size={15} /><span><strong>{PLATFORM_NAMES[connected].short} is connected.</strong> Your numbers are below.</span></div>;
  if (one("connected") === "hubspot") return <div className="inline-notice done" role="status"><Icon name="check" size={15} /><span><strong>HubSpot is connected.</strong> Ad spend per new customer now uses your won deals.</span></div>;
  const message = one("message");
  const named = LIVE_PLATFORMS.find((item) => item === one("platform"));
  const platform = one("platform") === "hubspot" ? "HubSpot" : named ? PLATFORM_NAMES[named].short : "Facebook";
  if (one("connect") === "error" || one("connect") === "cancelled") return <div className="inline-notice strong" role="alert"><Icon name="alert" size={15} /><span><strong>{platform} isn&rsquo;t connected.</strong> {message ?? "Try again."}</span></div>;
  return null;
}

function HubSpotCard({ state }: { state: HubSpotState }) {
  const connect = (label: string) => <ConnectLink className="button button-small" href="/api/connect/hubspot/start">{label}</ConnectLink>;
  const body: Record<HubSpotState["state"], React.ReactNode> = {
    "not-set-up": <span className="muted">Connect HubSpot to see what a customer really costs, not just a lead. Set up the Merismos HubSpot app first (docs/07, section 7).</span>,
    "service-key": <span className="muted">Using the HubSpot key in .env.local, which suits one company. Once the Merismos HubSpot app is set up, each business connects its own HubSpot here.</span>,
    "not-connected": <span className="muted">See what a customer really costs, not just a lead. Read-only: Merismos never changes anything in HubSpot.</span>,
    expired: <span className="muted">The HubSpot connection has stopped working. Reconnect it to keep cost per customer up to date.</span>,
    connected: <span className="muted">{state.state === "connected" ? `${state.connection.accountName ?? "Your HubSpot account"}. ` : ""}Read-only: Merismos never changes anything in HubSpot.</span>,
  };
  return (
    <section className="card connection-card">
      <div>
        <strong>{state.state === "connected" ? "Connected to HubSpot" : state.state === "service-key" ? "HubSpot (from .env.local)" : "Sales from HubSpot"}</strong>
        {body[state.state]}
      </div>
      <div className="connection-actions">
        {state.state === "not-connected" ? connect("Connect HubSpot") : null}
        {state.state === "expired" ? connect("Reconnect HubSpot") : null}
        {state.state === "connected" || state.state === "expired" ? <form action={disconnectHubspot}><PendingButton className="button button-small" pendingLabel="Disconnecting…">Disconnect</PendingButton></form> : null}
      </div>
    </section>
  );
}

function ConnectCard({ platform, title, body, button, disabled = false }: { platform: LiveAdPlatform; title: string; body: string; button?: string; disabled?: boolean }) {
  return (
    <section className="card connect-card brand-banner">
      <div>
        <h2>{title}</h2>
        <p>{body}</p>
      </div>
      {disabled ? null : (
        <ConnectLink className="button button-inverse button-large" href={`/api/connect/${platform}/start`}>
          {button ?? `Connect ${PLATFORM_NAMES[platform].short}`}
          <Icon name="arrowRight" size={16} />
        </ConnectLink>
      )}
    </section>
  );
}

/** "top": the four numbers and a decision per campaign. "more": the daily chart and the full table. */
function Dashboard({ check, live, part }: { check: AdsCheck; live: boolean; part: "top" | "more" }) {
  const money = moneyFormatter(check.currency);
  const { summary, sales } = check;
  const platform: LiveAdPlatform = LIVE_PLATFORMS.find((item) => item === check.platform) ?? "meta";
  const result = platform === "meta" ? { one: "lead", many: "Leads" } : { one: "conversion", many: "Conversions" };
  const counter = PLATFORM_NAMES[platform].counter;
  const placements = check.placements?.length ? check.placements.slice(0, 3).map((place) => `${place.name} ${money(place.spend)}`).join(" · ") : null;
  const costPerCustomer = sales && sales.wonDeals > 0 ? summary.spend / sales.wonDeals : null;
  const words = { one: result.one, many: result.many.toLowerCase() };
  const decisions = decideCampaigns(check.campaigns, money, words);
  if (part === "more") {
    return (
      <>
      {check.daily?.length ? (
        <section className="card chart-card">
          <header><h2>Spend and {result.many.toLowerCase()} per day</h2><p>Last {check.days} days</p></header>
          <TrendChart points={check.daily} currency={check.currency} resultWord={result.many} />
        </section>
      ) : null}

      <section className="card">
        <div className="card-header"><div><h2>Campaigns</h2><p>Biggest spend first.</p></div></div>
        <div className="table-scroll">
          <table className="data-table campaign-table">
            <thead><tr><th>Campaign</th><th>Status</th><th>Daily budget</th><th>Spent</th><th>{result.many}</th><th>Per {result.one}</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {check.campaigns.map((campaign) => <CampaignRow key={campaign.id} campaign={campaign} money={money} live={live} platform={platform} />)}
            </tbody>
          </table>
        </div>
      </section>
      </>
    );
  }
  return (
    <>
      <div className="big-numbers four">
        <div className="card big-number"><span>Spent, last {check.days} days</span><strong>{money(summary.spend)}</strong><small>{placements ?? check.accountName}</small></div>
        <div className="card big-number"><span>{result.many}</span><strong>{summary.leads.toLocaleString("en-US")}</strong><small>as counted by {counter}</small></div>
        <div className="card big-number"><span>Cost per {result.one}</span><strong>{summary.costPerLead === null ? "–" : money(summary.costPerLead)}</strong><small>spend ÷ {result.many.toLowerCase()}</small></div>
        {sales ? (
          <div className="card big-number"><span>Ad spend per new customer</span><strong>{costPerCustomer === null ? "–" : money(costPerCustomer)}</strong><small>{sales.wonDeals} deals won in HubSpot</small></div>
        ) : (
          <div className="card big-number"><span>Click rate</span><strong>{summary.clickRate === null ? "–" : `${(summary.clickRate * 100).toFixed(2)}%`}</strong><small>of people who saw an ad</small></div>
        )}
      </div>
      {check.salesNote ? <p className="muted">HubSpot: {check.salesNote}</p> : null}

      <section className="card">
        <div className="card-header">
          <div>
            <h2>A decision for each campaign</h2>
            <p>From the last {check.days} days, compared with your own averages. Nothing changes until you say yes.</p>
          </div>
        </div>
        {decisions.length ? (
          <ul className="decision-list">
            {decisions.map((decision) => <DecisionRow key={decision.campaignId} decision={decision} money={money} live={live} platform={platform} words={words} />)}
          </ul>
        ) : (
          <p className="tool-body muted">No campaigns have spent anything in the last {check.days} days.</p>
        )}
      </section>

    </>
  );
}

function DecisionRow({ decision, money, live, platform, words }: { decision: Decision; money: (amount: number) => string; live: boolean; platform: LiveAdPlatform; words: { one: string; many: string } }) {
  const action = decision.action;
  const { metrics } = decision;
  const facts = [
    `${money(metrics.spend)} spent`,
    `${metrics.results} ${metrics.results === 1 ? words.one : words.many}`,
    metrics.costPerResult !== null ? `${money(metrics.costPerResult)} per ${words.one}` : null,
    metrics.clickRate !== null ? `${(metrics.clickRate * 100).toFixed(2)}% clicked` : null,
  ].filter(Boolean);
  return (
    <li className={`decision decision-${decision.verdict}`}>
      <div className="decision-main">
        <div className="decision-head">
          <span className={`verdict-tag verdict-${decision.verdict}`}>{VERDICT_LABELS[decision.verdict]}</span>
          <strong>{decision.campaignName}</strong>
        </div>
        <p className="decision-headline">{decision.headline}</p>
        {decision.reasons.length ? (
          <ul className="decision-reasons">
            {decision.reasons.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        ) : null}
        <p className="decision-facts">{facts.join(" · ")}</p>
        {action?.type === "revise" ? <ReviseDrafts platform={platform} campaignId={decision.campaignId} campaignName={decision.campaignName} problem={action.problem} live={live} /> : null}
      </div>
      <div className="fix-action">
        {action?.type === "pause" ? (
          <FixButton live={live} primary fix={{ action: "pause", campaignId: decision.campaignId, platform }} label="Pause this campaign" confirm={`Pause "${decision.campaignName}"? It stops spending straight away. You can turn it back on any time.`} />
        ) : action?.type === "budget" ? (
          <FixButton live={live} primary fix={{ action: "budget", campaignId: decision.campaignId, dailyBudget: action.to, platform }} label={`Change budget to ${money(action.to)}/day`} confirm={`Change the daily budget of "${decision.campaignName}" from ${money(action.from)} to ${money(action.to)}?`} />
        ) : action?.type === "resume" ? (
          <FixButton live={live} fix={{ action: "resume", campaignId: decision.campaignId, platform }} label="Turn back on" confirm={`Turn "${decision.campaignName}" back on? It starts spending its budget again.`} />
        ) : null}
      </div>
    </li>
  );
}

function statusLabel(status: string): string {
  if (status === "ACTIVE") return "Running";
  if (status === "PAUSED" || status === "CAMPAIGN_PAUSED") return "Paused";
  return status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ");
}

function CampaignRow({ campaign, money, live, platform }: { campaign: Campaign; money: (amount: number) => string; live: boolean; platform: LiveAdPlatform }) {
  const running = campaign.effectiveStatus === "ACTIVE";
  return (
    <tr>
      <td><strong>{campaign.name}</strong></td>
      <td><span className={running ? "status-pill status-accent" : "status-pill status-neutral"}>{statusLabel(campaign.effectiveStatus)}</span></td>
      <td>{campaign.dailyBudget === null ? <span className="muted">{NO_DAILY_BUDGET[platform]}</span> : money(campaign.dailyBudget)}</td>
      <td>{money(campaign.spend)}</td>
      <td>{campaign.leads}</td>
      <td>{campaign.leads > 0 ? money(campaign.spend / campaign.leads) : "–"}</td>
      <td>
        {campaign.status === "ACTIVE" ? (
          <FixButton live={live} fix={{ action: "pause", campaignId: campaign.id, platform }} label="Pause" confirm={`Pause "${campaign.name}"? It stops spending straight away.`} />
        ) : campaign.status === "PAUSED" ? (
          <FixButton live={live} fix={{ action: "resume", campaignId: campaign.id, platform }} label="Turn on" confirm={`Turn "${campaign.name}" back on? It starts spending its budget again.`} />
        ) : null}
      </td>
    </tr>
  );
}
