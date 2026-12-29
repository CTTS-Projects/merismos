"use client";

import { ActionButton } from "@/components/action-button";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { SectionTitle } from "@/components/primitives";
import { WebsiteAvatar } from "@/components/website-avatar";
import { runStream } from "@/lib/ndjson";
import type { CompetitorResearch } from "@/lib/research/types";
import { Progress, QuoteMark, RunMetaLine } from "./shared";

const MAX = 4;

type Suggestion = { domain: string; name: string; why: string; kind: "direct" | "indirect" | "" };
type Filters = { where: string; size: "any" | "similar" | "leaders"; kind: "both" | "direct" | "indirect" };

export function CompetitorTool({ initial, saved, live }: { initial: CompetitorResearch | null; saved: string[]; live: boolean }) {
  const [domains, setDomains] = useState<string[]>(saved.length ? saved.slice(0, MAX) : [""]);
  const [result, setResult] = useState<CompetitorResearch | null>(initial);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [filters, setFilters] = useState<Filters>({ where: "", size: "any", kind: "both" });
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  const filled = domains.map((domain) => domain.trim()).filter(Boolean);
  const chosen = new Set(filled.map((domain) => domain.toLowerCase().replace(/^www\./, "")));

  async function suggest() {
    setSuggesting(true);
    setError(null);
    try {
      const response = await fetch("/api/research/competitors/suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(filters) });
      const data = (await response.json()) as { suggestions?: Suggestion[]; error?: string };
      if (!response.ok || !data.suggestions) throw new Error(data.error ?? "Couldn't suggest competitors.");
      if (data.suggestions.length === 0) throw new Error("No competitors matched. Loosen the filters or add them yourself.");
      setSuggestions(data.suggestions);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't suggest competitors.");
    } finally {
      setSuggesting(false);
    }
  }

  /** Ticks a suggestion in or out of the list to compare (up to four). */
  function toggle(domain: string) {
    if (chosen.has(domain)) {
      setDomains((current) => {
        const next = current.filter((value) => value.trim().toLowerCase().replace(/^www\./, "") !== domain);
        return next.length ? next : [""];
      });
      return;
    }
    if (filled.length >= MAX) {
      setError(`You can compare up to ${MAX} at a time. Untick one first.`);
      return;
    }
    setError(null);
    setDomains([...filled, domain]);
  }

  async function run() {
    if (filled.length === 0) {
      setError("Add at least one competitor’s website first.");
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
          <div><SectionTitle icon="globe">Competitor websites</SectionTitle><p>Find suggestions or add up to {MAX} websites.</p></div>
        </div>
        <div className="tool-body">
          <div className="filter-row" role="group" aria-label="Find competitors">
            <label className="field">
              <span>Where they sell</span>
              <input value={filters.where} maxLength={80} placeholder="Anywhere, or e.g. Nigeria" onChange={(event) => setFilters({ ...filters, where: event.target.value })} />
            </label>
            <label className="field">
              <span>Size</span>
              <select value={filters.size} onChange={(event) => setFilters({ ...filters, size: event.target.value as Filters["size"] })}>
                <option value="any">Any size</option>
                <option value="similar">About my size</option>
                <option value="leaders">The big names</option>
              </select>
            </label>
            <label className="field">
              <span>Kind</span>
              <select value={filters.kind} onChange={(event) => setFilters({ ...filters, kind: event.target.value as Filters["kind"] })}>
                <option value="both">Both kinds</option>
                <option value="direct">Same kind of product</option>
                <option value="indirect">Other ways to solve the same problem</option>
              </select>
            </label>
            <ActionButton className="button" onClick={() => void suggest()} busy={suggesting} busyLabel="Searching…" disabled={progress !== null}>
              <Icon name="search" size={15} />Find competitors
            </ActionButton>
          </div>
          {suggestions.length ? (
            <ul className="suggestion-list" aria-label="Suggested competitors">
              {suggestions.map((item) => (
                <li key={item.domain}>
                  <label className={chosen.has(item.domain) ? "is-on" : ""}>
                    <input type="checkbox" checked={chosen.has(item.domain)} onChange={() => toggle(item.domain)} />
                    <span className="suggestion-profile">
                      <WebsiteAvatar name={item.name || item.domain} domain={item.domain} />
                      <span>
                        <strong>{item.name || item.domain}</strong>
                        <small>{item.domain}{item.kind ? ` · ${item.kind === "direct" ? "same kind of product" : "other way to solve it"}` : ""}</small>
                        {item.why ? <em>{item.why}</em> : null}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : null}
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
            <ActionButton className="button button-primary" onClick={() => void run()} busy={progress !== null} busyLabel="Comparing…" disabled={suggesting}>
              Compare with my business <Icon name="arrowRight" size={16} />
            </ActionButton>
            <span className="muted">{live ? "Takes about 2 minutes. Costs about $0.05–0.40." : "You'll see an example until your AI key is added."}</span>
          </div>
          {progress ? <Progress message={progress} /> : null}
        </div>
      </section>

      {result ? <CompetitorResults result={result} /> : null}
    </>
  );
}

function CompetitorResults({ result }: { result: CompetitorResearch }) {
  return (
    <>
      <div className="result-head"><RunMetaLine meta={result} extra={`${result.competitors.length} competitor${result.competitors.length === 1 ? "" : "s"} compared`} /></div>
      <section className="card highlight-card">
        <div className="card-header"><SectionTitle icon="target">How you can stand out</SectionTitle></div>
        <ol className="theme-list">
          {result.anglesToOwn.map((angle, index) => (
            <li key={angle.angle} className="theme"><strong>{index + 1}. {angle.angle}</strong><p>{angle.why}</p></li>
          ))}
        </ol>
      </section>
      <div className="competitor-grid">
        {result.competitors.map((competitor) => (
          <article key={competitor.domain} className="card competitor-card">
            <div className="card-header"><div className="competitor-identity"><WebsiteAvatar name={competitor.name} domain={result.mode === "live" ? competitor.domain : null} /><div><h3>{competitor.name}</h3><p>{competitor.domain}</p></div></div></div>
            {competitor.error && !competitor.positioning ? (
              <p className="card-note">{competitor.error}</p>
            ) : (
              <dl className="competitor-facts">
                <div><dt>How they describe themselves</dt><dd>{competitor.positioning}</dd></div>
                <div><dt>Who they sell to</dt><dd>{competitor.primaryBuyer}</dd></div>
                <div><dt>Pricing</dt><dd>{competitor.pricingModel}</dd></div>
                <div><dt>What they do well</dt><dd><ul>{competitor.strengths.map((item) => <li key={item}>{item}</li>)}</ul></dd></div>
                <div><dt>What they don&rsquo;t say</dt><dd><ul>{competitor.gaps.map((item) => <li key={item}>{item}</li>)}</ul></dd></div>
              </dl>
            )}
            {competitor.proof.length ? (
              <details className="inline-details">
                <summary>Proof they show ({competitor.proof.length})</summary>
                {competitor.proof.map((proof, index) => (
                  <div key={index} className="claim-cell">
                    <span>{proof.statement}</span>
                    <span className="quote-text">&ldquo;{proof.quote}&rdquo;</span>
                    <QuoteMark verified={proof.verified} />
                  </div>
                ))}
              </details>
            ) : null}
          </article>
        ))}
      </div>
      <details className="card more-detail">
        <summary><span>Differences and cautions</span><Icon name="chevronDown" size={16} /></summary>
        <div className="tool-body">
          <ul className="plain-list">{result.differences.map((item) => <li key={item}>{item}</li>)}</ul>
          <p className="eyebrow">Don&rsquo;t copy</p>
          <ul className="plain-list">{result.avoid.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      </details>
    </>
  );
}
