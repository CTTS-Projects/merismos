"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/primitives";
import { runStream } from "@/lib/ndjson";
import type { CompetitorResearch } from "@/lib/research/types";
import { Progress, QuoteMark, RunMetaLine } from "./shared";

const MAX = 4;

export function CompetitorTool({ initial, saved, live }: { initial: CompetitorResearch | null; saved: string[]; live: boolean }) {
  const [domains, setDomains] = useState<string[]>(saved.length ? saved.slice(0, MAX) : [""]);
  const [result, setResult] = useState<CompetitorResearch | null>(initial);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);

  const filled = domains.map((domain) => domain.trim()).filter(Boolean);

  async function suggest() {
    setSuggesting(true);
    setError(null);
    try {
      const response = await fetch("/api/research/competitors/suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = (await response.json()) as { domains?: string[]; error?: string };
      if (!response.ok || !data.domains) throw new Error(data.error ?? "Couldn't suggest competitors.");
      if (data.domains.length === 0) throw new Error("No competitors found. Add them yourself.");
      setDomains([...new Set([...filled, ...data.domains])].slice(0, MAX));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't suggest competitors.");
    } finally {
      setSuggesting(false);
    }
  }

  async function run() {
    if (filled.length === 0) {
      setError("Add at least one competitor website.");
      return;
    }
    setError(null);
    setProgress("Starting");
    try {
      setResult(await runStream<CompetitorResearch>("/api/research/competitors", { domains: filled }, setProgress));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The comparison failed.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <section className="card tool-input">
        <div className="card-header">
          <div><h2>Competitors to compare</h2><p>Up to {MAX} websites. Merismos reads up to four pages of each and compares them with your Business Twin.</p></div>
          <button type="button" className="button" onClick={() => void suggest()} disabled={suggesting || progress !== null}>
            <Icon name="search" size={15} />{suggesting ? "Searching…" : "Suggest competitors"}
          </button>
        </div>
        <div className="tool-body">
          <div className="domain-list">
            {domains.map((domain, index) => (
              <div className="domain-row" key={index}>
                <label className="field">
                  <span className="sr-only">Competitor {index + 1}</span>
                  <input value={domain} placeholder="competitor.com" onChange={(event) => setDomains((current) => current.map((value, i) => (i === index ? event.target.value : value)))} />
                </label>
                <button type="button" className="icon-button" aria-label="Remove" onClick={() => setDomains((current) => (current.length === 1 ? [""] : current.filter((_, i) => i !== index)))}>
                  <Icon name="trash" size={15} />
                </button>
              </div>
            ))}
          </div>
          {domains.length < MAX ? (
            <button type="button" className="button button-small" onClick={() => setDomains((current) => [...current, ""])}><Icon name="plus" size={14} />Add another</button>
          ) : null}
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <button className="button button-primary" type="button" onClick={() => void run()} disabled={progress !== null}>
              {progress ? "Working…" : "Compare"}
              {progress ? null : <Icon name="arrowRight" size={16} />}
            </button>
            <span className="muted">{live ? "About $0.20–0.40 per run. Suggestions use web search." : "No Claude key: you'll see sample output."}</span>
          </div>
          {progress ? <Progress message={progress} /> : null}
        </div>
      </section>

      {result ? <CompetitorResults result={result} /> : (
        <section className="card">
          <EmptyState icon="crosshair" title="No comparison yet" body="Add the competitors your buyers also look at. You'll see how each one positions itself, the proof it uses, what it leaves unsaid, and the angles you can own." />
        </section>
      )}
    </>
  );
}

function CompetitorResults({ result }: { result: CompetitorResearch }) {
  return (
    <>
      <div className="result-head"><RunMetaLine meta={result} extra={`${result.competitors.length} competitor${result.competitors.length === 1 ? "" : "s"}`} /></div>
      <div className="competitor-grid">
        {result.competitors.map((competitor) => (
          <article key={competitor.domain} className="card competitor-card">
            <div className="card-header">
              <div><h3>{competitor.name}</h3><p>{competitor.domain} · {competitor.pagesRead} pages read</p></div>
            </div>
            {competitor.error && !competitor.positioning ? (
              <p className="tool-body muted">{competitor.error}</p>
            ) : (
              <dl className="competitor-facts">
                <div><dt>Positioning</dt><dd>{competitor.positioning}</dd></div>
                <div><dt>Buyer</dt><dd>{competitor.primaryBuyer}</dd></div>
                <div><dt>Pricing</dt><dd>{competitor.pricingModel}</dd></div>
                <div>
                  <dt>Proof they use</dt>
                  <dd>
                    {competitor.proof.length ? competitor.proof.map((proof, index) => (
                      <div key={index} className="claim-cell">
                        <span>{proof.statement}</span>
                        <span className="quote-text">&ldquo;{proof.quote}&rdquo;</span>
                        <QuoteMark verified={proof.verified} />
                      </div>
                    )) : <span className="muted">None shown</span>}
                  </dd>
                </div>
                <div><dt>Does well</dt><dd><ul>{competitor.strengths.map((item) => <li key={item}>{item}</li>)}</ul></dd></div>
                <div><dt>Leaves unsaid</dt><dd><ul>{competitor.gaps.map((item) => <li key={item}>{item}</li>)}</ul></dd></div>
              </dl>
            )}
          </article>
        ))}
      </div>
      <div className="theme-columns">
        <section className="card">
          <div className="card-header"><div><h2>Angles you can own</h2><p>Built on your approved claims, not theirs.</p></div></div>
          <ol className="theme-list">
            {result.anglesToOwn.map((angle) => (
              <li key={angle.angle} className="theme"><strong>{angle.angle}</strong><p>{angle.why}</p></li>
            ))}
          </ol>
        </section>
        <section className="card">
          <div className="card-header"><div><h2>Where you differ, and what not to copy</h2></div></div>
          <div className="tool-body">
            <ul className="plain-list">{result.differences.map((item) => <li key={item}>{item}</li>)}</ul>
            <p className="eyebrow">Don&rsquo;t copy</p>
            <ul className="plain-list">{result.avoid.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </section>
      </div>
    </>
  );
}
