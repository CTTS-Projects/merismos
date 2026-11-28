import type { Metadata } from "next";
import Link from "next/link";
import { setClaimStatus } from "@/app/actions/knowledge";
import { ApproveTwinButton } from "@/components/approve-twin-button";
import { Icon } from "@/components/icon";
import { EmptyState, PageHeader, StatusPill } from "@/components/primitives";
import { isAnswersSource } from "@/lib/analysis/answers";
import { getKnowledge, type ClaimRecord, type KnowledgeData } from "@/lib/data/knowledge";
import { getViewer } from "@/lib/data/viewer";

export const metadata: Metadata = { title: "Your business" };

export default async function BusinessPage() {
  const viewer = await getViewer();
  if (viewer.mode !== "live") return <BusinessView data={SAMPLE} example />;

  const data = viewer.workspace && !viewer.setupNeeded ? await getKnowledge(viewer.workspace.id) : null;
  if (!data) {
    return (
      <div className="page research-page">
        <PageHeader title="Your business" description="Start with your website, or answer a few questions if you don’t have one. We write a short profile for you to check." />
        <section className="card">
          <EmptyState
            icon="globe"
            title="No profile yet"
            body="Type your website address, or answer a few short questions if you don’t have a website yet. It takes about a minute, and nothing is sent to anyone."
            action={
              <div className="empty-actions">
                <Link className="button button-primary" href="/onboarding?start=website">Read my website <Icon name="arrowRight" size={15} /></Link>
                <Link className="button" href="/onboarding?start=questions"><Icon name="pen" size={15} />No website? Answer a few questions</Link>
              </div>
            }
          />
        </section>
      </div>
    );
  }
  return <BusinessView data={data} />;
}

function fitWords(fit: number): string {
  if (fit >= 85) return "Strong fit";
  if (fit >= 70) return "Good fit";
  return "Worth testing";
}

function pageName(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname === "/" ? "your home page" : parsed.pathname.replace(/\/$/, "");
  } catch {
    return "your website";
  }
}

function BusinessView({ data, example = false }: { data: KnowledgeData; example?: boolean }) {
  const { twin, claims, segments } = data;
  const isDraft = twin.status === "draft";
  const approved = claims.filter((claim) => claim.status === "approved").length;
  const waiting = claims.filter((claim) => claim.status === "inferred").length;
  const fromAnswers = Boolean(twin.fromAnswers);
  const where = fromAnswers ? "in your answers" : "on your site";

  return (
    <div className="page research-page business-page">
      <PageHeader
        title={twin.companyName}
        description={fromAnswers ? "What we took from your answers. Check it’s right." : "What we learned from your website. Check it’s right."}
        actions={
          example ? null : (
            <>
              {fromAnswers
                ? <Link className="button" href="/onboarding?start=questions"><Icon name="pen" size={15} />Edit your answers</Link>
                : <Link className="button" href="/onboarding?start=website"><Icon name="refresh" size={15} />Read my website again</Link>}
              {isDraft ? <ApproveTwinButton twinId={twin.id} /> : null}
            </>
          )
        }
      />

      {example ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>This is an example.</strong> Sign in and read your own website to see yours.</span></div>
      ) : isDraft ? (
        <div className="inline-notice" role="status">
          <Icon name="alert" size={15} />
          <span><strong>Not approved yet.</strong> Read it through. If it&rsquo;s right, press &ldquo;Yes, this is right&rdquo;. Approving never sends anything to anyone.</span>
        </div>
      ) : (
        <div className="inline-notice done" role="status"><Icon name="checkCircle" size={15} /><span><strong>Approved.</strong> Step 1 is done. <Link href="/customers">Go to step 2: Customers</Link></span></div>
      )}

      <section className="card profile-card">
        <div className="card-header"><div><h2>Your business in short</h2></div>{isDraft ? <StatusPill label="Needs your OK" tone="strong" /> : <StatusPill label="Approved" tone="accent" />}</div>
        <div className="tool-body">
          <p className="profile-summary">{twin.summary || twin.positioning}</p>
          <dl className="profile-facts">
            {twin.primaryBuyer ? <div><dt>Who buys it</dt><dd>{twin.primaryBuyer}</dd></div> : null}
            {twin.problem ? <div><dt>Their problem</dt><dd>{twin.problem}</dd></div> : null}
            {twin.outcome ? <div><dt>What they get</dt><dd>{twin.outcome}</dd></div> : null}
            {twin.salesMotion ? <div><dt>How you sell</dt><dd>{twin.salesMotion}</dd></div> : null}
          </dl>
          {twin.neverClaim.length ? (
            <div className="never-say">
              <strong>We&rsquo;ll never say this about you</strong>
              <ul>{twin.neverClaim.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          ) : null}
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div><h2>Facts we can use in your marketing</h2><p>{approved} approved{waiting ? `, ${waiting} waiting for you` : ""}. Only approved facts are ever used.</p></div>
        </div>
        {claims.length === 0 ? (
          <EmptyState icon="book" title="No facts found yet" body={fromAnswers ? "Your answers didn’t include much we could quote. Add things like how long you’ve been running, how many customers you have or your reviews, then try again." : "Your website didn't state much we could quote. Add customer results or clear product details to your site, then read it again."} />
        ) : (
          <ul className="fact-rows">
            {claims.map((claim) => (
              <li key={claim.id} className={`fact-row ${claim.status}`}>
                <div>
                  <strong>{claim.statement}</strong>
                  <small>
                    {claim.source && isAnswersSource(claim.source.url)
                      ? "From your answers"
                      : claim.source
                        ? <>Found on <a className="source-link" href={claim.source.url} target="_blank" rel="noreferrer">{pageName(claim.source.url)}<Icon name="external" size={11} /></a></>
                        : `Our guess, not ${where}`}
                    {claim.quote && !claim.quoteVerified ? ` · we couldn’t find these exact words ${where}` : ""}
                  </small>
                </div>
                <FactState claim={claim} example={example} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {segments.length > 0 ? (
        <section className="card">
          <div className="card-header"><div><h2>Best customers to go after</h2><p>Our suggestions, based on your {fromAnswers ? "answers" : "website"}. You&rsquo;ll be able to change them later.</p></div></div>
          <ul className="fact-rows">
            {segments.map((segment) => (
              <li key={segment.id} className="fact-row">
                <div><strong>{segment.name}</strong><small>{segment.reason}</small></div>
                <StatusPill label={fitWords(segment.fit)} tone={segment.fit >= 85 ? "accent" : "neutral"} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function FactState({ claim, example }: { claim: ClaimRecord; example: boolean }) {
  const label = claim.status === "approved" ? "Approved" : claim.status === "disputed" ? "Not true" : claim.status === "expired" ? "Out of date" : "Needs your OK";
  const actions: { status: "approved" | "disputed" | "inferred"; label: string }[] =
    claim.status === "approved"
      ? [{ status: "disputed", label: "Not true" }]
      : claim.status === "disputed" || claim.status === "expired"
        ? [{ status: "inferred", label: "Undo" }]
        : [
            { status: "approved", label: "True" },
            { status: "disputed", label: "Not true" },
          ];
  return (
    <div className="fact-state">
      <span className="fact-label">{label}</span>
      {example ? null : (
        <div className="claim-actions">
          {actions.map((action) => (
            <form action={setClaimStatus} key={action.status}>
              <input type="hidden" name="claimId" value={claim.id} />
              <input type="hidden" name="status" value={action.status} />
              <button className={action.status === "approved" ? "button button-small button-primary" : "button button-small"} type="submit">
                {action.status === "approved" ? <Icon name="check" size={13} /> : null}
                {action.label}
              </button>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}

const now = new Date().toISOString();
const SAMPLE: KnowledgeData = {
  activeVersion: null,
  twin: {
    id: "example",
    version: 1,
    status: "approved",
    companyName: "Example Co",
    summary: "Example Co sells invoicing software that chases late payments automatically for small agencies.",
    positioning: null,
    primaryBuyer: "Owner or finance lead at an agency with 5–50 staff",
    problem: "Hours lost every week chasing clients who pay late",
    outcome: "Clients pay on time without anyone chasing",
    salesMotion: "Free trial, then a monthly plan",
    neverClaim: ["Guaranteed payment", "Legal or tax advice"],
    approvedAt: now,
    createdAt: now,
  },
  claims: [
    { id: "c1", statement: "Sends payment reminders automatically", category: "offer", status: "approved", confidence: 90, quote: null, quoteVerified: true, source: { url: "https://example.com/features", title: "Features", fetchedAt: now } },
    { id: "c2", statement: "Used by more than 2,000 agencies", category: "proof", status: "inferred", confidence: 80, quote: null, quoteVerified: true, source: { url: "https://example.com/", title: "Home", fetchedAt: now } },
    { id: "c3", statement: "Plans start at $29 a month", category: "pricing", status: "approved", confidence: 95, quote: null, quoteVerified: true, source: { url: "https://example.com/pricing", title: "Pricing", fetchedAt: now } },
  ],
  segments: [
    { id: "s1", name: "Design agencies with 10–50 staff", fit: 90, reason: "Many small invoices and no finance team", angle: null },
    { id: "s2", name: "IT consultancies billing monthly", fit: 78, reason: "Regular invoices, often paid late", angle: null },
  ],
};
