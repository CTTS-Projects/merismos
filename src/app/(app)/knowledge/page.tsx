import type { Metadata } from "next";
import Link from "next/link";
import { setClaimStatus } from "@/app/actions/knowledge";
import { ApproveTwinButton } from "@/components/approve-twin-button";
import { Icon } from "@/components/icon";
import { BrandMark } from "@/components/logo";
import { EmptyState, PageHeader, StatusPill } from "@/components/primitives";
import { evidence } from "@/lib/demo-data";
import { getKnowledge, type ClaimRecord, type KnowledgeData } from "@/lib/data/knowledge";
import { getViewer } from "@/lib/data/viewer";
import { evidenceTone } from "@/lib/tone";

export const metadata: Metadata = { title: "Knowledge" };

export default async function KnowledgePage() {
  const viewer = await getViewer();
  if (viewer.mode !== "live") return <SampleKnowledge />;

  const data = viewer.workspace && !viewer.setupNeeded ? await getKnowledge(viewer.workspace.id) : null;
  if (!data) {
    return (
      <div className="page knowledge-page">
        <PageHeader
          eyebrow="Business twin"
          title="What Merismos knows—and why."
          description="This is the approved commercial memory shared by every agent. Inferences can shape a proposal; only supported facts can become customer-facing claims."
        />
        <section className="card">
          <EmptyState
            icon="scan"
            title="No Business Twin yet"
            body="Analyse your website to draft one. Every claim it finds keeps a link to the page it came from, and nothing is used until you approve it."
            action={<Link className="button button-primary" href="/onboarding">Analyse your website <Icon name="arrowRight" size={15} /></Link>}
          />
        </section>
      </div>
    );
  }

  return <LiveKnowledge data={data} />;
}

// --------------------------------------------------------------------------
// Live workspace
// --------------------------------------------------------------------------

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

function readAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Read today";
  if (days === 1) return "Read yesterday";
  return `Read ${days} days ago`;
}

function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname === "/" ? parsed.hostname.replace(/^www\./, "") : parsed.pathname;
  } catch {
    return url;
  }
}

function readiness({ twin, claims }: KnowledgeData) {
  const approved = (list: ClaimRecord[]) => list.filter((claim) => claim.status === "approved").length;
  const offer = claims.filter((claim) => claim.category === "offer" || claim.category === "pricing");
  const proof = claims.filter((claim) => claim.category === "proof" || claim.category === "customer");
  const proofApproved = approved(proof);
  const isApproved = twin.status === "approved";

  const areas = [
    {
      key: "identity",
      label: "Company identity",
      score: isApproved ? 100 : 60,
      note: isApproved && twin.approvedAt ? `Approved ${dayFormat.format(new Date(twin.approvedAt))}` : "Approve the draft to lock it in",
    },
    {
      key: "offer",
      label: "Offer and pricing",
      score: offer.length ? Math.round((approved(offer) / offer.length) * 100) : 0,
      note: offer.length ? `${approved(offer)} of ${offer.length} claims approved` : "No offer claims found yet",
    },
    {
      key: "evidence",
      label: "Customer evidence",
      score: Math.min(100, proofApproved * 25),
      note: `${proofApproved} approved proof point${proofApproved === 1 ? "" : "s"}`,
    },
    {
      key: "boundaries",
      label: "Brand boundaries",
      score: Math.min(100, twin.neverClaim.length * 25),
      note: `${twin.neverClaim.length} prohibited claim${twin.neverClaim.length === 1 ? "" : "s"} recorded`,
    },
  ];
  const total = Math.round(areas.reduce((sum, area) => sum + area.score, 0) / areas.length);
  const weakest = [...areas].sort((a, b) => a.score - b.score)[0];
  return { areas, total, weakest };
}

const nextSource: Record<string, string> = {
  identity: "Approve the Business Twin so every part of Merismos works from the same brief.",
  offer: "Review the offer claims below. If your pricing or product pages are thin, improve them and analyse again.",
  evidence: "Add case studies or customer results to your site. Proof is what turns a claim into something outreach can say.",
  boundaries: "Record what Merismos must never promise for you, so drafts can't cross that line.",
};

function LiveKnowledge({ data }: { data: KnowledgeData }) {
  const { twin, claims, segments, activeVersion } = data;
  const isDraft = twin.status === "draft";
  const { areas, total, weakest } = readiness(data);

  return (
    <div className="page knowledge-page">
      <PageHeader
        eyebrow={`Business twin · version ${twin.version}${isDraft ? " · draft" : ""}`}
        title="What Merismos knows—and why."
        description="This is the approved commercial memory shared by every agent. Inferences can shape a proposal; only supported facts can become customer-facing claims."
        actions={
          <>
            <Link className="button" href="/onboarding"><Icon name="scan" size={15} />Analyse again</Link>
            {isDraft ? <ApproveTwinButton twinId={twin.id} /> : null}
          </>
        }
      />

      {isDraft ? (
        <div className="inline-notice" role="status">
          <Icon name="alert" size={15} />
          <span>
            <strong>This version is a draft.</strong>{" "}
            {activeVersion ? `Version ${activeVersion} stays active until you approve it. ` : ""}
            Approving accepts the description and approves claims whose quotes were found on your site. It never authorises sending.
          </span>
        </div>
      ) : null}

      <div className="knowledge-layout">
        <section className="business-twin-card card">
          <div className="twin-cover">
            <span className="twin-initial">{twin.companyName.charAt(0)}</span>
            <span className="twin-version">
              Version {twin.version} · {isDraft ? `draft from ${dayFormat.format(new Date(twin.createdAt))}` : twin.approvedAt ? `approved ${dayFormat.format(new Date(twin.approvedAt))}` : "approved"}
            </span>
          </div>
          <div className="twin-content">
            <div className="twin-title">
              <div><p className="eyebrow">{isDraft ? "Draft identity" : "Approved identity"}</p><h2>{twin.companyName}</h2></div>
              {isDraft ? <StatusPill label="Needs approval" tone="strong" /> : <StatusPill label="Approved" tone="accent" />}
            </div>
            <p className="twin-positioning">{twin.positioning || twin.summary}</p>
            <dl className="twin-definitions">
              {twin.primaryBuyer ? <div><dt>Primary buyer</dt><dd>{twin.primaryBuyer}</dd></div> : null}
              {twin.problem ? <div><dt>Problem</dt><dd>{twin.problem}</dd></div> : null}
              {twin.outcome ? <div><dt>Outcome</dt><dd>{twin.outcome}</dd></div> : null}
              {twin.salesMotion ? <div><dt>Sales motion</dt><dd>{twin.salesMotion}</dd></div> : null}
              {twin.neverClaim.length ? <div><dt>Never claim</dt><dd>{twin.neverClaim.join("; ")}</dd></div> : null}
            </dl>
          </div>
        </section>

        <section className="knowledge-readiness card">
          <div className="card-header"><div><h2>Knowledge readiness</h2><p>Coverage before agents can act</p></div><span className="readiness-total">{total}<small>/ 100</small></span></div>
          <div className="knowledge-area-list">
            {areas.map((area) => (
              <div className="knowledge-area" key={area.label}>
                <div><strong>{area.label}</strong><small>{area.note}</small></div>
                <span className="knowledge-bar"><i style={{ width: `${area.score}%` }} /></span>
                <em>{area.score}%</em>
              </div>
            ))}
          </div>
          <div className="knowledge-callout">
            <Icon name="filePlus" size={18} />
            <div><strong>Best next step</strong><p>{nextSource[weakest.key]}</p></div>
          </div>
        </section>
      </div>

      {segments.length > 0 ? (
        <>
          <div className="section-heading"><div><h2>Markets to test first</h2><p>Hypotheses from your website. Sizing arrives when a company-data provider is connected.</p></div></div>
          <section className="card segment-list">
            {segments.map((segment) => (
              <div className="segment-row" key={segment.id}>
                <span className="fit-badge" style={{ "--fit": `${segment.fit}%` } as React.CSSProperties}><i>{segment.fit}</i><small>fit</small></span>
                <div><strong>{segment.name}</strong><small>{segment.reason}{segment.angle ? ` · Angle: ${segment.angle}` : ""}</small></div>
              </div>
            ))}
          </section>
        </>
      ) : null}

      <div className="section-heading">
        <div><h2>Claim and evidence registry</h2><p>Every statement keeps its source. Approve what&rsquo;s true; dispute what isn&rsquo;t.</p></div>
        <span className="registry-count">{claims.length} statements</span>
      </div>
      <section className="card evidence-registry">
        {claims.length === 0 ? (
          <EmptyState icon="book" title="No claims yet" body="The analysis didn't find statements it could support with a quote. Add proof to your site and analyse again." />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Statement</th><th>Source</th><th>Freshness</th><th>State</th><th><span className="sr-only">Review</span></th></tr></thead>
              <tbody>
                {claims.map((claim) => (
                  <tr key={claim.id}>
                    <td>
                      <div className="evidence-statement">
                        <span className={`evidence-dot dot-${claim.status}`} />
                        <div className="claim-cell">
                          <strong>{claim.statement}</strong>
                          {claim.quote ? <small>&ldquo;{claim.quote}&rdquo;{claim.quoteVerified ? "" : " · not found on the page"}</small> : null}
                        </div>
                      </div>
                    </td>
                    <td className="muted">
                      {claim.source ? <a className="source-link" href={claim.source.url} target="_blank" rel="noreferrer">{pathOf(claim.source.url)}<Icon name="external" size={12} /></a> : "No source"}
                    </td>
                    <td className="muted nowrap">{claim.source ? readAgo(claim.source.fetchedAt) : "—"}</td>
                    <td><StatusPill label={claim.status} tone={evidenceTone(claim.status)} /></td>
                    <td><ClaimActions claim={claim} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function ClaimActions({ claim }: { claim: ClaimRecord }) {
  const actions: { status: "approved" | "disputed" | "inferred"; label: string }[] =
    claim.status === "approved"
      ? [{ status: "disputed", label: "Dispute" }]
      : claim.status === "disputed" || claim.status === "expired"
        ? [{ status: "inferred", label: "Reopen" }]
        : [
            { status: "approved", label: "Approve" },
            { status: "disputed", label: "Dispute" },
          ];
  return (
    <div className="claim-actions">
      {actions.map((action) => (
        <form action={setClaimStatus} key={action.status}>
          <input type="hidden" name="claimId" value={claim.id} />
          <input type="hidden" name="status" value={action.status} />
          <button className={action.status === "approved" ? "button button-small button-primary" : "button button-small"} type="submit">
            {action.label}
          </button>
        </form>
      ))}
    </div>
  );
}

// --------------------------------------------------------------------------
// Demo mode (no Supabase keys): sample data
// --------------------------------------------------------------------------

const knowledgeAreas = [
  { label: "Company identity", score: 100, note: "Verified domain and positioning" },
  { label: "Offer and pricing", score: 84, note: "2 inferred details need review" },
  { label: "Customer evidence", score: 72, note: "11 approved proof points" },
  { label: "Brand boundaries", score: 91, note: "3 prohibited claims recorded" },
];

function SampleKnowledge() {
  return (
    <div className="page knowledge-page">
      <PageHeader
        eyebrow="Business twin · version 7"
        title="What Merismos knows—and why."
        description="This is the approved commercial memory shared by every agent. Inferences can shape a proposal; only supported facts can become customer-facing claims."
        actions={<><button className="button"><Icon name="search" size={15} />Find evidence</button><button className="button button-primary"><Icon name="plus" size={15} />Add source</button></>}
      />

      <div className="knowledge-layout">
        <section className="business-twin-card card">
          <div className="twin-cover">
            <BrandMark className="twin-symbol" />
            <span className="twin-version">Version 7 · approved 17 Nov</span>
          </div>
          <div className="twin-content">
            <div className="twin-title"><div><p className="eyebrow">Approved identity</p><h2>Merismos</h2></div><StatusPill label="Ready" tone="accent" /></div>
            <p className="twin-positioning">A governed marketing operating system that turns company evidence into measurable growth experiments.</p>
            <dl className="twin-definitions">
              <div><dt>Primary buyer</dt><dd>Founder or growth lead at a lean B2B company</dd></div>
              <div><dt>Problem</dt><dd>Acquisition tools produce activity without a reliable learning loop</dd></div>
              <div><dt>Outcome</dt><dd>Qualified pipeline with visible evidence, cost, and decision history</dd></div>
              <div><dt>Never claim</dt><dd>Guaranteed meetings, guaranteed revenue, or universal legal compliance</dd></div>
            </dl>
            <button className="button"><Icon name="settings" size={15} />Review business twin</button>
          </div>
        </section>

        <section className="knowledge-readiness card">
          <div className="card-header"><div><h2>Knowledge readiness</h2><p>Coverage before agents can act</p></div><span className="readiness-total">84<small>/ 100</small></span></div>
          <div className="knowledge-area-list">
            {knowledgeAreas.map((area) => (
              <div className="knowledge-area" key={area.label}>
                <div><strong>{area.label}</strong><small>{area.note}</small></div>
                <span className="knowledge-bar"><i style={{ width: `${area.score}%` }} /></span>
                <em>{area.score}%</em>
              </div>
            ))}
          </div>
          <div className="knowledge-callout"><Icon name="filePlus" size={18} /><div><strong>Best next source</strong><p>Connect three recent sales-call transcripts. They will strengthen objection and buyer-language coverage.</p></div><button className="button button-small">Connect</button></div>
        </section>
      </div>

      <div className="section-heading"><div><h2>Claim and evidence registry</h2><p>Every statement has a source, state, and freshness window.</p></div><span className="registry-count">{evidence.length} statements</span></div>
      <section className="card evidence-registry">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Statement</th><th>Source</th><th>Freshness</th><th>State</th><th /></tr></thead>
            <tbody>
              {evidence.map((item) => (
                <tr key={item.id}>
                  <td><div className="evidence-statement"><span className={`evidence-dot dot-${item.status}`} /><strong>{item.statement}</strong></div></td>
                  <td>{item.source}</td>
                  <td className="muted">{item.freshness}</td>
                  <td><StatusPill label={item.status} tone={evidenceTone(item.status)} /></td>
                  <td><button className="icon-button" aria-label={`Open ${item.statement}`}><Icon name="chevronRight" size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
