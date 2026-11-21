import type { Metadata } from "next";
import Link from "next/link";
import { chooseAdAccount, disconnectAds, disconnectHubspot } from "@/app/actions/ads";
import { AdDraftsTool } from "@/components/ads/ad-drafts";
import { FixButton } from "@/components/ads/fix-button";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { metaAdsState, moneyFormatter, type AdsState } from "@/lib/ads/check";
import { sampleAdsCheck } from "@/lib/ads/samples";
import type { AdDrafts, AdsCheck, Campaign, Finding } from "@/lib/ads/types";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { hubspotState, type HubSpotState } from "@/lib/sales/hubspot-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ads" };

const OTHER_PLATFORMS = [
  { name: "Google Ads", needs: "Google Ads API access through a Google Cloud project" },
  { name: "LinkedIn", needs: "LinkedIn Marketing API approval" },
  { name: "TikTok", needs: "TikTok for Business developer approval" },
  { name: "X", needs: "X Ads API approval" },
  { name: "Microsoft (Bing)", needs: "A Microsoft Advertising developer token" },
];

type Params = Promise<Record<string, string | string[] | undefined>>;

export default async function AdsPage({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const viewer = await getViewer();
  const aiLive = integrationStatus().ai;

  let state: AdsState | { state: "sample" } | { state: "no-workspace" };
  let drafts: AdDrafts | null = null;
  let hubspot: HubSpotState | null = null;
  if (viewer.mode !== "live") state = { state: "sample" };
  else if (!viewer.workspace) state = { state: "no-workspace" };
  else {
    const supabase = await createSupabaseServerClient();
    state = supabase ? await metaAdsState(supabase, viewer.workspace.id) : { state: "sample" };
    hubspot = supabase ? await hubspotState(supabase, viewer.workspace.id) : null;
    drafts = (await latestRun<AdDrafts>(viewer.workspace.id, "ad_drafts"))?.result ?? null;
  }

  const check = state.state === "ok" ? state.check : state.state === "sample" ? sampleAdsCheck() : null;
  const live = state.state === "ok";

  return (
    <div className="page research-page ads-page">
      <PageHeader
        icon="megaphone"
        eyebrow="Grow"
        title="Your ads."
        description="See what each campaign costs and brings in, fix what's wasting money, and get fresh ad ideas. Nothing changes in your ads until you say yes."
      />

      <QueryNotice params={params} />

      {state.state === "sample" ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>Example numbers.</strong> Sign in and connect Facebook to see your own.</span></div>
      ) : null}

      {state.state === "no-workspace" ? (
        <div className="inline-notice" role="status"><Icon name="alert" size={15} /><span>Finish <Link href="/onboarding">step 1</Link> first, so your ads have a business to belong to.</span></div>
      ) : null}

      {state.state === "not-set-up" ? (
        <ConnectCard title="Connect Facebook and Instagram ads" body="Facebook isn't set up in .env.local yet. Add META_APP_ID, META_APP_SECRET and META_LOGIN_CONFIG_ID (see docs/07-ads-access-checklist.md), then restart." disabled />
      ) : null}

      {state.state === "needs-migration" ? (
        <div className="inline-notice strong" role="status"><Icon name="alert" size={15} /><span><strong>One database update first.</strong> In Supabase, open SQL Editor, paste <code>supabase/migrations/0003_phase3.sql</code> and press Run. Then refresh this page.</span></div>
      ) : null}

      {state.state === "not-connected" ? (
        <ConnectCard title="Connect Facebook and Instagram ads" body="You'll sign in with Facebook and pick your ad account. Merismos can then read your campaign numbers. It only changes something when you press Yes on a suggestion." />
      ) : null}

      {state.state === "expired" ? (
        <ConnectCard title="Reconnect Facebook" body={`${state.message} This happens every couple of months, or after a password change. It takes one click.`} button="Reconnect Facebook" />
      ) : null}

      {state.state === "choose-account" ? (
        <section className="card connect-card">
          <span className="icon-tile solid" aria-hidden="true"><Icon name="megaphone" size={21} /></span>
          <div>
            <h2>Which ad account should Merismos look after?</h2>
            <p>Your Facebook login can see {state.connection.accounts.length} ad accounts. Pick the one for this business.</p>
            <div className="account-choices">
              {state.connection.accounts.map((account) => (
                <form key={account.id} action={chooseAdAccount}>
                  <input type="hidden" name="accountId" value={account.id} />
                  <button className="button" type="submit" disabled={!account.active}>
                    {account.name} <span className="muted">· {account.currency}{account.active ? "" : " · not active"}</span>
                  </button>
                </form>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {state.state === "error" ? (
        <div className="inline-notice strong" role="alert"><Icon name="alert" size={15} /><span><strong>Couldn&rsquo;t load your ads.</strong> {state.message}</span></div>
      ) : null}

      {check ? <Dashboard check={check} live={live} /> : null}

      {state.state !== "no-workspace" ? <AdDraftsTool initial={drafts} live={aiLive && viewer.mode === "live"} /> : null}

      {state.state === "ok" || state.state === "choose-account" || state.state === "error" ? (
        <section className="card connection-card">
          <div>
            <strong>Connected to Facebook</strong>
            <span className="muted">
              {state.connection.accountName ? `Ad account: ${state.connection.accountName}. ` : ""}
              {state.connection.tokenExpiresAt ? `Reconnect by ${new Date(state.connection.tokenExpiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.` : ""}
            </span>
          </div>
          <div className="connection-actions">
            {state.connection.accounts.length > 1 && state.state !== "choose-account" ? (
              <details className="inline-details">
                <summary>Switch ad account</summary>
                <div className="account-choices">
                  {state.connection.accounts.filter((account) => account.id !== state.connection.accountId).map((account) => (
                    <form key={account.id} action={chooseAdAccount}>
                      <input type="hidden" name="accountId" value={account.id} />
                      <button className="button button-small" type="submit" disabled={!account.active}>{account.name}</button>
                    </form>
                  ))}
                </div>
              </details>
            ) : null}
            <form action={disconnectAds}><button className="button button-small" type="submit">Disconnect</button></form>
          </div>
        </section>
      ) : null}

      {hubspot ? <HubSpotCard state={hubspot} /> : null}

      <section className="card">
        <div className="card-header"><div><h2>Other ad platforms</h2><p>Each one needs its own approval from the platform first. Steps are in Help and in docs/07-ads-access-checklist.md.</p></div></div>
        <ul className="platform-list">
          {OTHER_PLATFORMS.map((platform) => (
            <li key={platform.name}><strong>{platform.name}</strong><span className="muted">Needs: {platform.needs}</span><span className="nav-soon">Not yet</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function QueryNotice({ params }: { params: Record<string, string | string[] | undefined> }) {
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : undefined);
  if (one("connected") === "meta") return <div className="inline-notice done" role="status"><Icon name="check" size={15} /><span><strong>Facebook is connected.</strong> Your numbers are below.</span></div>;
  if (one("connected") === "hubspot") return <div className="inline-notice done" role="status"><Icon name="check" size={15} /><span><strong>HubSpot is connected.</strong> Ad spend per new customer now uses your won deals.</span></div>;
  const message = one("message");
  const platform = one("platform") === "hubspot" ? "HubSpot" : "Facebook";
  if (one("connect") === "error" || one("connect") === "cancelled") return <div className="inline-notice strong" role="alert"><Icon name="alert" size={15} /><span><strong>{platform} isn&rsquo;t connected.</strong> {message ?? "Try again."}</span></div>;
  return null;
}

function HubSpotCard({ state }: { state: HubSpotState }) {
  const connect = (label: string) => <a className="button button-small" href="/api/connect/hubspot/start">{label}</a>;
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
        {state.state === "connected" || state.state === "expired" ? <form action={disconnectHubspot}><button className="button button-small" type="submit">Disconnect</button></form> : null}
      </div>
    </section>
  );
}

function ConnectCard({ title, body, button = "Connect Facebook", disabled = false }: { title: string; body: string; button?: string; disabled?: boolean }) {
  return (
    <section className="card connect-card brand-banner">
      <div>
        <h2>{title}</h2>
        <p>{body}</p>
      </div>
      {disabled ? null : (
        <a className="button button-inverse button-large" href="/api/connect/meta/start">
          {button}
          <Icon name="arrowRight" size={16} />
        </a>
      )}
    </section>
  );
}

const SEVERITY = { high: "Fix first", medium: "Worth a look", good: "Good news" } as const;

function Dashboard({ check, live }: { check: AdsCheck; live: boolean }) {
  const money = moneyFormatter(check.currency);
  const { summary, sales } = check;
  const costPerCustomer = sales && sales.wonDeals > 0 ? summary.spend / sales.wonDeals : null;
  return (
    <>
      <div className="big-numbers four">
        <div className="card big-number"><span>Spent, last {check.days} days</span><strong>{money(summary.spend)}</strong><small>{check.accountName}</small></div>
        <div className="card big-number"><span>Leads</span><strong>{summary.leads.toLocaleString("en-US")}</strong><small>as counted by Facebook</small></div>
        <div className="card big-number"><span>Cost per lead</span><strong>{summary.costPerLead === null ? "–" : money(summary.costPerLead)}</strong><small>spend ÷ leads</small></div>
        {sales ? (
          <div className="card big-number"><span>Ad spend per new customer</span><strong>{costPerCustomer === null ? "–" : money(costPerCustomer)}</strong><small>{sales.wonDeals} deals won in HubSpot</small></div>
        ) : (
          <div className="card big-number"><span>Click rate</span><strong>{summary.clickRate === null ? "–" : `${(summary.clickRate * 100).toFixed(2)}%`}</strong><small>of people who saw an ad</small></div>
        )}
      </div>
      {check.salesNote ? <p className="muted">HubSpot: {check.salesNote}</p> : null}

      <section className="card">
        <div className="card-header"><div><h2>What to fix</h2><p>{check.findings.length ? "Checked against your last 30 days. Each suggestion waits for your OK." : "Nothing needs fixing right now. Merismos checks again every time you open this page."}</p></div></div>
        {check.findings.length ? (
          <ul className="fix-list">
            {check.findings.map((finding) => <FindingRow key={finding.id} finding={finding} money={money} live={live} />)}
          </ul>
        ) : null}
      </section>

      <section className="card">
        <div className="card-header"><div><h2>Your campaigns</h2><p>Running and paused campaigns, biggest spend first.</p></div></div>
        <div className="table-scroll">
          <table className="data-table campaign-table">
            <thead><tr><th>Campaign</th><th>Status</th><th>Daily budget</th><th>Spent</th><th>Leads</th><th>Per lead</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {check.campaigns.map((campaign) => <CampaignRow key={campaign.id} campaign={campaign} money={money} live={live} />)}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function FindingRow({ finding, money, live }: { finding: Finding; money: (amount: number) => string; live: boolean }) {
  const action = finding.action;
  return (
    <li className={`fix-item ${finding.severity}`}>
      <div>
        <span className={`fix-tag ${finding.severity}`}>{SEVERITY[finding.severity]}</span>
        <h3>{finding.title}</h3>
        <p className="fix-campaign">{finding.campaignName}</p>
        <p>{finding.detail}</p>
      </div>
      <div className="fix-action">
        {action?.type === "pause" ? (
          <FixButton live={live} primary fix={{ action: "pause", campaignId: finding.campaignId }} label="Pause this campaign" confirm={`Pause "${finding.campaignName}"? It stops spending straight away. You can turn it back on any time.`} />
        ) : action?.type === "budget" ? (
          <FixButton live={live} primary fix={{ action: "budget", campaignId: finding.campaignId, dailyBudget: action.to }} label={`Change budget to ${money(action.to)}/day`} confirm={`Change the daily budget of "${finding.campaignName}" from ${money(action.from)} to ${money(action.to)}?`} />
        ) : action?.type === "new-ads" ? (
          <a className="button button-small" href="#new-ads">Write fresh ads</a>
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

function CampaignRow({ campaign, money, live }: { campaign: Campaign; money: (amount: number) => string; live: boolean }) {
  const running = campaign.effectiveStatus === "ACTIVE";
  return (
    <tr>
      <td><strong>{campaign.name}</strong></td>
      <td><span className={running ? "status-pill status-accent" : "status-pill status-neutral"}>{statusLabel(campaign.effectiveStatus)}</span></td>
      <td>{campaign.dailyBudget === null ? <span className="muted">Set per ad set</span> : money(campaign.dailyBudget)}</td>
      <td>{money(campaign.spend)}</td>
      <td>{campaign.leads}</td>
      <td>{campaign.leads > 0 ? money(campaign.spend / campaign.leads) : "–"}</td>
      <td>
        {campaign.status === "ACTIVE" ? (
          <FixButton live={live} fix={{ action: "pause", campaignId: campaign.id }} label="Pause" confirm={`Pause "${campaign.name}"? It stops spending straight away.`} />
        ) : campaign.status === "PAUSED" ? (
          <FixButton live={live} fix={{ action: "resume", campaignId: campaign.id }} label="Turn on" confirm={`Turn "${campaign.name}" back on? It starts spending its budget again.`} />
        ) : null}
      </td>
    </tr>
  );
}
