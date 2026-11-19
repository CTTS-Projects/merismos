import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { PageHeader, StatusPill } from "@/components/primitives";
import { adPlatformStatus, type AdPlatform } from "@/lib/env";

export const metadata: Metadata = { title: "Ads" };

const PLATFORMS: { id: AdPlatform; name: string; role: string; pilot: string; phase: string }[] = [
  { id: "google", name: "Google Ads", role: "Search intent: people looking for what you sell.", pilot: "Explorer access (automatic), then Basic after brand verification", phase: "Phase 3" },
  { id: "meta", name: "Meta", role: "Facebook and Instagram: cheap reach and retargeting.", pilot: "Your own ad accounts work while the app is in development", phase: "Phase 3" },
  { id: "linkedin", name: "LinkedIn", role: "Targeting by job title and company: the best B2B fit.", pilot: "Advertising API, Development tier: read any account, edit up to 5", phase: "Phase 4" },
  { id: "tiktok", name: "TikTok", role: "Short video reach; strongest for consumer and creator-led products.", pilot: "Marketing API app review, plus a sandbox ad account to build against", phase: "Phase 4" },
  { id: "x", name: "X", role: "Reach around news, tech and finance conversations.", pilot: "Ads API access request per app, reviewed by X", phase: "Phase 4" },
  { id: "microsoft", name: "Microsoft Ads", role: "Extra search traffic; imports Google campaigns.", pilot: "Developer token from the Microsoft Advertising developer portal", phase: "Phase 5" },
];

const SAMPLE_ROWS = [
  { platform: "Google Ads", spend: 4_820, leads: 61, qualified: 19 },
  { platform: "Meta", spend: 3_150, leads: 88, qualified: 9 },
  { platform: "LinkedIn", spend: 5_400, leads: 34, qualified: 17 },
  { platform: "TikTok", spend: 900, leads: 22, qualified: 1 },
  { platform: "X", spend: 600, leads: 7, qualified: 1 },
];

const SAMPLE_FINDINGS = [
  { title: "Pause 14 search terms with $1,180 spent and no qualified leads", rule: "Cost per qualified lead over 3× target after enough clicks", action: "Pause, reversible", tone: "strong" as const },
  { title: "LinkedIn campaign \"Ops leaders, UK\" is budget-limited and winning", rule: "Best cost per qualified lead three days running", action: "Raise budget 20%, inside the daily cap", tone: "accent" as const },
  { title: "Meta ad \"Friday afternoons\" is wearing out", rule: "Frequency up 40%, click rate down by half", action: "Draft three new versions from approved claims", tone: "neutral" as const },
];

const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default function AdsPage() {
  const status = adPlatformStatus();
  return (
    <div className="page research-page">
      <PageHeader
        eyebrow="Paid media"
        title="Every ad platform, judged on pipeline."
        description="Merismos reads each account, audits it daily and proposes changes with the rule and evidence behind them. You approve; it applies, logs and can undo. Rules can run on their own once you trust them, always inside a cap."
      />

      <section className="card">
        <div className="card-header"><div><h2>Platforms</h2><p>An app is ready once its keys are in your environment. Connecting each ad account comes next, in Phase 3.</p></div></div>
        <div className="platform-grid">
          {PLATFORMS.map((platform) => (
            <article key={platform.id} className="platform-card">
              <div className="platform-top">
                <strong>{platform.name}</strong>
                <StatusPill label={status[platform.id] ? "App ready" : "Not set up"} tone={status[platform.id] ? "accent" : "neutral"} />
              </div>
              <p>{platform.role}</p>
              <dl>
                <div><dt>Access for a pilot</dt><dd>{platform.pilot}</dd></div>
                <div><dt>Connects in</dt><dd>{platform.phase}</dd></div>
              </dl>
            </article>
          ))}
        </div>
        <p className="card-note">Step-by-step setup and what to send back for each platform: <code>docs/07-ads-access-checklist.md</code>.</p>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>One view across platforms</h2><p>Sample data. Cost per qualified lead needs HubSpot connected.</p></div><StatusPill label="Sample" tone="neutral" /></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Platform</th><th>Spend, 30 days</th><th>Leads</th><th>Cost per lead</th><th>Qualified</th><th>Cost per qualified lead</th></tr></thead>
            <tbody>
              {SAMPLE_ROWS.map((row) => (
                <tr key={row.platform}>
                  <td className="table-primary">{row.platform}</td>
                  <td>{money.format(row.spend)}</td>
                  <td>{row.leads}</td>
                  <td>{money.format(row.spend / row.leads)}</td>
                  <td>{row.qualified}</td>
                  <td>{money.format(row.spend / row.qualified)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="card-note">Meta has the cheapest leads and the most expensive qualified ones. Judging on cost per lead alone would move budget the wrong way.</p>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>Daily audit</h2><p>Sample proposals. Each one names the rule that triggered it and waits for your approval.</p></div><StatusPill label="Sample" tone="neutral" /></div>
        <ul className="issue-list">
          {SAMPLE_FINDINGS.map((finding) => (
            <li key={finding.title} className="issue">
              <StatusPill label={finding.action} tone={finding.tone} />
              <div>
                <strong>{finding.title}</strong>
                <p>{finding.rule}</p>
              </div>
              <div className="issue-actions">
                <button type="button" className="button button-small" disabled><Icon name="check" size={14} />Approve</button>
                <button type="button" className="button button-small" disabled>Dismiss</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
