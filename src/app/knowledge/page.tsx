import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { BrandMark } from "@/components/logo";
import { PageHeader, StatusPill } from "@/components/primitives";
import { evidence } from "@/lib/demo-data";
import { evidenceTone } from "@/lib/tone";

export const metadata: Metadata = { title: "Knowledge" };

const knowledgeAreas = [
  { label: "Company identity", score: 100, note: "Verified domain and positioning" },
  { label: "Offer and pricing", score: 84, note: "2 inferred details need review" },
  { label: "Customer evidence", score: 72, note: "11 approved proof points" },
  { label: "Brand boundaries", score: 91, note: "3 prohibited claims recorded" },
];

export default function KnowledgePage() {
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
