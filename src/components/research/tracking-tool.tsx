"use client";

import { ActionButton } from "@/components/action-button";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { EmptyState, StatusPill } from "@/components/primitives";
import type { TagCategory, TrackingResult } from "@/lib/research/types";
import { Progress, RunMetaLine } from "./shared";

const CATEGORY: Record<TagCategory, string> = { "tag-manager": "Tag manager", analytics: "Analytics", ads: "Ad platform", consent: "Consent", crm: "CRM", product: "Product analytics" };

export function TrackingTool({ initial, defaultUrl }: { initial: TrackingResult | null; defaultUrl: string }) {
  const [url, setUrl] = useState(defaultUrl);
  const [result, setResult] = useState<TrackingResult | null>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/research/tracking", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const data = (await response.json()) as TrackingResult & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "The check failed.");
      setResult(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The check failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card tool-input">
        <div className="card-header"><div><h2>Check your website</h2><p>We look at your home page and sign-up or pricing pages to see what tracking is installed. Free, and nothing is changed.</p></div></div>
        <form className="tool-body" onSubmit={(event) => void run(event)}>
          <div className="field-row">
            <label className="field"><span>Your website</span><input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="acme.com" required /></label>
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <ActionButton className="button button-primary" type="submit" busy={busy} busyLabel="Checking…">Check my website <Icon name="arrowRight" size={16} /></ActionButton>
            <span className="muted">Takes about 30 seconds.</span>
          </div>
          {busy ? <Progress message="Looking at your pages" /> : null}
        </form>
      </section>

      {result ? <TrackingResults result={result} /> : (
        <section className="card"><EmptyState icon="activity" title="No check yet" body="Before you spend money on ads, make sure your website counts visits and sign-ups correctly. This takes 30 seconds." /></section>
      )}
    </>
  );
}

function TrackingResults({ result }: { result: TrackingResult }) {
  return (
    <>
      <div className="result-head"><RunMetaLine meta={result} extra={`${result.pagesChecked.filter((page) => page.ok).length} pages checked`} /></div>
      <section className="card">
        <div className="card-header"><div><h2>Results for {result.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</h2></div></div>
        <ul className="check-list">
          {result.checks.map((check) => (
            <li key={check.label} className={check.ok ? "ok" : ""}>
              <Icon name={check.ok ? "checkCircle" : "alert"} size={16} />
              <strong>{check.label}</strong>
              <span>{check.detail}</span>
            </li>
          ))}
        </ul>
      </section>
      {result.issues.length ? (
        <section className="card">
          <div className="card-header"><div><h2>What to fix</h2><p>Most important first. Send this list to whoever runs your website.</p></div></div>
          <ul className="issue-list">
            {result.issues.map((issue) => (
              <li key={issue.title} className={`issue ${issue.severity}`}>
                <StatusPill label={issue.severity === "high" ? "Fix first" : issue.severity === "medium" ? "Fix soon" : "Good to know"} tone={issue.severity === "high" ? "strong" : issue.severity === "medium" ? "accent" : "neutral"} />
                <div><strong>{issue.title}</strong><p>{issue.detail}</p></div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <details className="card more-detail">
        <summary><span>Technical details: {result.tags.length} tracking tags found</span><Icon name="chevronDown" size={16} /></summary>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Tag</th><th>Type</th><th>IDs</th><th>Loads per page</th></tr></thead>
            <tbody>
              {result.tags.map((tag) => (
                <tr key={tag.id}>
                  <td className="table-primary">{tag.label}</td>
                  <td className="muted">{CATEGORY[tag.category]}</td>
                  <td>{tag.ids.length ? tag.ids.map((id) => <code key={id}>{id}</code>) : <span className="muted">Not shown</span>}</td>
                  <td>{tag.loads}</td>
                </tr>
              ))}
              {result.tags.length === 0 ? <tr><td colSpan={4} className="muted">No tags found.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
