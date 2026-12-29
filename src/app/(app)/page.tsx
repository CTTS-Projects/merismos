import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { count, moneyFull, moneyShort } from "@/components/charts/format";
import { Meter } from "@/components/charts/meter";
import { RankedBars, type BarRow } from "@/components/charts/ranked-bars";
import { StatTile, type Delta } from "@/components/charts/stat-tile";
import { TrendChart } from "@/components/charts/trend-chart";
import { Icon } from "@/components/icon";
import { BrandMark } from "@/components/logo";
import { PageHeader } from "@/components/primitives";
import { countVerdicts, VERDICT_LABELS, type Verdict } from "@/lib/ads/decisions";
import { allDecisions, combine, resultWords, weekChange } from "@/lib/dashboard";
import { getAgentState, waitingCount } from "@/lib/data/agent";
import { getProgress } from "@/lib/data/progress";
import { getViewer, type Workspace } from "@/lib/data/viewer";
import { showExamples } from "@/lib/env";
import { readiness } from "@/lib/growth/readiness";
import { gatherGrowth, type GrowthData } from "@/lib/growth/gather";
import { sampleGrowth } from "@/lib/growth/sample-growth";
import { laterList, SETUP_LATER_COOKIE, setupActive, startHref } from "@/lib/setup";
import { nextStep, STEPS } from "@/lib/steps";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ShowMore } from "@/components/show-more";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const viewer = await getViewer();
  const live = viewer.mode === "live";
  const workspace = live ? viewer.workspace : null;
  const progress = await getProgress(workspace?.id ?? null);
  const next = nextStep(progress);
  const databaseReady = !(live && viewer.setupNeeded);
  // Setup comes first: until the steps are done or put off, Home is the next step.
  const later = laterList((await cookies()).get(SETUP_LATER_COOKIE)?.value);
  if (next && databaseReady && setupActive(progress, later, workspace?.id ?? null)) redirect(startHref(next, progress));
  // No business (or no database) yet means no numbers of our own to show.
  const noData = !live || !workspace || !databaseReady;
  const examples = noData && showExamples(live);

  return (
    <div className="page home-page">
      <PageHeader title="Home" icon="gauge" description="Your next step and recent results." />

      {next ? (
        <section className="next-step brand-banner">
          <BrandMark className="banner-mark" />
          <div>
            <p className="next-step-count">Step {next.number} of {STEPS.length}</p>
            <h2>{next.key === "business" && progress.business === "started" ? "Check your business profile" : next.title}</h2>
            <p>{next.why}</p>
          </div>
          <Link className="button button-inverse button-large" href={startHref(next, progress)}>
            {next.key === "business" && progress.business === "started" ? "Review" : "Start"}
            <Icon name="arrowRight" size={16} />
          </Link>
        </section>
      ) : null}

      {examples ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>Example numbers.</strong> Your own appear once you sign in and connect your ads.</span></div>
      ) : workspace && !noData ? (
        <Suspense fallback={null}>
          <AgentStrip workspaceId={workspace.id} />
        </Suspense>
      ) : null}

      {noData && !examples ? (
        <p className="home-empty">Your numbers show here once your business is set up and your ads are connected.</p>
      ) : (
        <Suspense fallback={<DashboardWaiting />}>
          <Dashboard workspace={noData ? null : workspace} />
        </Suspense>
      )}
    </div>
  );
}

/** One line about the agent: how many things wait for a yes, and a way in. */
async function AgentStrip({ workspaceId }: { workspaceId: string }) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const state = await getAgentState(supabase, workspaceId).catch(() => null);
  if (!state || state.setupNeeded) return null;
  const waiting = state.enabled ? await waitingCount(supabase, workspaceId) : 0;
  return (
    <Link href="/agent" className={`agent-strip${waiting ? " has-waiting" : ""}`}>
      <Icon name="bot" size={18} />
      <span>
        <strong>{!state.enabled ? "The agent is stopped" : waiting ? `${waiting} thing${waiting === 1 ? "" : "s"} waiting for your yes or no` : "The agent is on. Nothing needs you right now."}</strong>
        <small>{state.enabled ? (state.lastRun ? `It last ran on ${new Date(state.lastRun.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}: ${state.lastRun.done.length} done on its own.` : "It runs every morning and afternoon.") : "It isn't reading replies or watching your ads. Turn it on from the Agent page."}</small>
      </span>
      <Icon name="arrowRight" size={16} />
    </Link>
  );
}

function DashboardWaiting() {
  return (
    <div className="dash-waiting" role="status">
      <span className="spinner" aria-hidden="true" />
      Reading your ad accounts and research
    </div>
  );
}

const pctText = (value: number) => `${value >= 0 ? "↑" : "↓"} ${Math.abs(Math.round(value * 100))}% on last week`;

function delta(change: number | null, upIsGood: boolean | null): Delta | null {
  if (change === null || !Number.isFinite(change)) return null;
  if (Math.abs(change) < 0.005) return { text: "Same as last week", good: null };
  return { text: pctText(change), good: upIsGood === null ? null : change > 0 === upIsGood };
}

async function Dashboard({ workspace }: { workspace: Workspace | null }) {
  let data: GrowthData;
  if (workspace) {
    const supabase = await createSupabaseServerClient();
    data = supabase ? await gatherGrowth(workspace, supabase) : sampleGrowth();
  } else data = sampleGrowth();

  const combined = combine(data.ads);
  const words = data.ads.length === 1 ? resultWords(data.ads[0].platform) : { one: "result", many: "results" };
  const Results = words.many.charAt(0).toUpperCase() + words.many.slice(1);
  const decisions = allDecisions(data.ads, (currency) => (amount) => moneyFull(amount, currency));
  const verdicts = countVerdicts(decisions);
  const ready = readiness(data);
  const done = ready.filter((item) => item.done).length;
  const mention = data.visibility?.summary.mentionRate ?? null;

  // Cost per result, last week against the week before (lower is better).
  let costChange: number | null = null;
  if (combined && combined.points.length >= 14) {
    const cost = (slice: typeof combined.points) => {
      const spend = slice.reduce((sum, point) => sum + point.spend, 0);
      const results = slice.reduce((sum, point) => sum + point.results, 0);
      return results > 0 ? spend / results : null;
    };
    const recent = cost(combined.points.slice(-7));
    const before = cost(combined.points.slice(-14, -7));
    costChange = recent !== null && before !== null ? (recent - before) / before : null;
  }

  const moneyRows: BarRow[] = !combined
    ? []
    : combined.platforms.length > 1
      ? combined.platforms.map((row) => ({ label: row.label, value: row.spend, display: moneyShort(row.spend, combined.currency), note: row.costPerResult ? `${moneyFull(row.costPerResult, combined.currency)} per ${words.one}` : `No ${words.many} yet` }))
      : topCampaignRows(data, combined.currency, words);

  return (
    <>
      {combined ? (
        <section className="stat-row" aria-label="Last 30 days">
          <StatTile label="Spent, last 30 days" value={moneyShort(combined.spend, combined.currency)} delta={delta(weekChange(combined.points, "spend"), null)} trend={combined.points.slice(-14).map((point) => point.spend)} trendLabel="Money spent per day, last 14 days" />
          <StatTile label={Results} value={count(combined.results)} delta={delta(weekChange(combined.points, "results"), true)} trend={combined.points.slice(-14).map((point) => point.results)} trendLabel={`${Results} per day, last 14 days`} />
          <StatTile label={`Cost per ${words.one}`} value={combined.results > 0 ? moneyFull(combined.spend / combined.results, combined.currency) : "–"} delta={delta(costChange, false)} note={combined.results > 0 ? undefined : `No ${words.many} yet`} />
          <StatTile label="AI assistants name you" value={mention === null ? "–" : `${Math.round(mention * 100)}%`} note={mention === null ? "Run the AI search check" : "of answers in the last check"} />
        </section>
      ) : (
        <section className="card connect-card brand-banner">
          <div>
            <h2>Connect your ads to see your numbers here</h2>
            <p>Spend, results and what to change, day by day, for Facebook, Instagram, Google, TikTok and X.</p>
          </div>
          <Link className="button button-inverse button-large" href="/ads">Connect ads<Icon name="arrowRight" size={16} /></Link>
        </section>
      )}

      {decisions.some((decision) => decision.verdict === "pause" || decision.verdict === "revise" || decision.verdict === "scale") ? (
        <div className="dash-grid halves home-act">
        {combined ? (
          <section className="card chart-card">
            <header><h2>What to do with your ads</h2><p>{decisions.length} campaigns checked</p></header>
            <ul className="verdict-counts">
              {(["pause", "revise", "scale", "keep"] as Verdict[]).map((verdict) => (
                <li key={verdict} className={`verdict-${verdict}`}><strong>{verdicts[verdict]}</strong><span>{VERDICT_LABELS[verdict]}</span></li>
              ))}
            </ul>
            <ul className="dash-decisions">
              {decisions.filter((decision) => decision.verdict !== "keep" && decision.verdict !== "off" && decision.verdict !== "wait").slice(0, 3).map((decision) => (
                <li key={`${decision.platform}:${decision.campaignId}`}>
                  <span className={`verdict-tag verdict-${decision.verdict}`}>{VERDICT_LABELS[decision.verdict]}</span>
                  <div><strong>{decision.campaignName}</strong><p>{decision.headline}</p></div>
                </li>
              ))}
            </ul>
            <Link className="text-link" href="/ads">See every decision<Icon name="arrowRight" size={14} /></Link>
          </section>
        ) : null}

        </div>
      ) : null}

      <ShowMore className="home-more" hint={`${combined ? "Daily chart, biggest campaigns, " : ""}best-seller readiness, trends and why customers buy`}>
      {combined ? (
        <div className="dash-grid">
          <section className="card chart-card dash-wide">
            <header>
              <h2>Spend and {words.many} per day</h2>
              <p>Last 30 days{combined.platforms.length > 1 ? `, ${combined.platforms.length} platforms together` : ""}{combined.leftOut.length ? `. Not included (other currency): ${combined.leftOut.join(", ")}` : ""}</p>
            </header>
            {combined.points.length ? <TrendChart points={combined.points} currency={combined.currency} resultWord={Results} /> : <p className="muted">The platforms didn&rsquo;t send day-by-day numbers this time.</p>}
          </section>
          <section className="card chart-card">
            <header>
              <h2>{combined.platforms.length > 1 ? "Where the money goes" : "Biggest campaigns"}</h2>
              <p>{combined.platforms.length > 1 ? "Spend per platform" : `Spend, with the cheapest ${words.many} in red`}</p>
            </header>
            {moneyRows.length ? <RankedBars rows={moneyRows} caption="Spend, largest first" emphasis={combined.platforms.length === 1} /> : <p className="muted">No spend yet.</p>}
            <Link className="text-link" href="/ads">Open Ads<Icon name="arrowRight" size={14} /></Link>
          </section>
        </div>
      ) : null}

      <div className="dash-grid halves">
        <section className="card chart-card">
          <header><h2>Best-seller readiness</h2><p>{done} of {ready.length} in place</p></header>
          <Meter value={done} max={ready.length} label="Best-seller readiness" />
          <ul className="readiness-list">
            {ready.map((item) => (
              <li key={item.key} className={item.done ? "done" : ""}>
                <span className="readiness-mark" aria-hidden="true">{item.done ? <Icon name="check" size={13} strokeWidth={2.6} /> : null}</span>
                {item.done ? <span>{item.label}</span> : <Link href={item.href}>{item.label}</Link>}
                <span className="sr-only">{item.done ? "(done)" : "(not yet)"}</span>
              </li>
            ))}
          </ul>
          <Link className="text-link" href="/best-seller">{data.plan ? "Open your best-seller plan" : "Write your best-seller plan"}<Icon name="arrowRight" size={14} /></Link>
        </section>

        <section className="card chart-card">
          <header><h2>Trending in your market</h2><p>{data.content ? `Checked ${new Date(data.content.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "Not checked yet"}</p></header>
          {data.content?.trends.length ? (
            <ul className="trend-list">
              {data.content.trends.slice(0, 3).map((trend) => (
                <li key={trend.title}>
                  <span className="trend-platform">{trend.platform}</span>
                  <strong>{trend.title}</strong>
                  <p>{trend.whyItWorks}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Find the posts your buyers are engaging with right now, and get content made for you that rides them.</p>
          )}
          <Link className="text-link" href="/content">{data.content ? "Open Content" : "Find what's trending"}<Icon name="arrowRight" size={14} /></Link>
        </section>

        <section className="card chart-card">
          <header><h2>Why customers buy</h2><p>{data.customers ? `From ${data.customers.itemsRead} reviews and notes` : "Not checked yet"}</p></header>
          {data.customers?.reasonsToBuy.length ? (
            <RankedBars
              caption="Reasons to buy, by how many customers mention them"
              rows={data.customers.reasonsToBuy.slice(0, 5).map((theme) => ({ label: theme.title, value: theme.mentions, display: `${theme.mentions}` }))}
            />
          ) : (
            <p className="muted">Add customer reviews or notes to see what makes people buy.</p>
          )}
          <Link className="text-link" href="/customers">Open Customers<Icon name="arrowRight" size={14} /></Link>
        </section>
      </div>
      </ShowMore>
    </>
  );
}

/** With one platform, the biggest campaigns by spend; the cheapest per result is highlighted. */
function topCampaignRows(data: GrowthData, currency: string, words: { one: string; many: string }): BarRow[] {
  const campaigns = data.ads.flatMap((check) => check.campaigns).filter((campaign) => campaign.spend > 0).sort((a, b) => b.spend - a.spend).slice(0, 5);
  const withResults = campaigns.filter((campaign) => campaign.leads + campaign.purchases > 0);
  const cheapest = withResults.sort((a, b) => a.spend / (a.leads + a.purchases) - b.spend / (b.leads + b.purchases))[0]?.id;
  return campaigns.map((campaign) => {
    const results = campaign.leads + campaign.purchases;
    return {
      label: campaign.name,
      value: campaign.spend,
      display: moneyShort(campaign.spend, currency),
      note: results ? `${moneyFull(campaign.spend / results, currency)} per ${words.one}` : `No ${words.many}`,
      highlight: campaign.id === cheapest,
    };
  });
}
