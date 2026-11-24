"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { CopyButton, Progress, RunMetaLine } from "@/components/research/shared";
import type { ContentPiece, ContentResearch } from "@/lib/growth/types";
import { runStream } from "@/lib/ndjson";

/**
 * Content: find what's working in the market right now (trending and viral
 * posts, competitors' content), then one standout piece made for this
 * business and a week of pieces built around it.
 */
export function ContentTool({ initial, live }: { initial: ContentResearch | null; live: boolean }) {
  const [result, setResult] = useState<ContentResearch | null>(initial);
  const [focus, setFocus] = useState(initial?.focus ?? "");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setError(null);
    setProgress("Starting");
    try {
      setResult(await runStream<ContentResearch>("/api/content", { focus }, setProgress));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Making your content failed.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <section className="card tool-input">
        <div className="card-header">
          <div>
            <h2>Find what&rsquo;s working, then make yours</h2>
            <p>Searches the web and X for trending posts, viral formats and what your competitors are posting. Then writes one piece for your product and a week of content around it.</p>
          </div>
        </div>
        <div className="tool-body">
          <label className="field">
            <span>Focus on a product or topic <em>(optional)</em></span>
            <input value={focus} maxLength={200} placeholder="e.g. our new annual plan" onChange={(event) => setFocus(event.target.value)} />
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <button className="button button-primary" type="button" onClick={() => void run()} disabled={progress !== null}>
              {progress ? "Working…" : result?.mode === "live" ? "Check again and make new content" : "Find what's working and make my content"}
              {progress ? null : <Icon name="arrowRight" size={16} />}
            </button>
            <span className="muted">{live ? "Takes about 2 minutes. Costs about 20–40 cents." : "You'll see an example until your AI key is added."}</span>
          </div>
          {progress ? <Progress message={progress} /> : null}
        </div>
      </section>

      {result ? <ContentResult result={result} /> : null}
    </>
  );
}

function Facts({ claimsUsed, unapproved }: { claimsUsed: string[]; unapproved: string[] }) {
  if (unapproved.length) return <p className="draft-warning"><Icon name="alert" size={14} />Uses something you haven&rsquo;t approved: {unapproved.join("; ")}. Check it before posting.</p>;
  if (claimsUsed.length) return <p className="draft-facts"><Icon name="check" size={14} />Only states approved facts</p>;
  return null;
}

function LinkOut({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
      See it<Icon name="external" size={13} />
    </a>
  );
}

function Piece({ piece }: { piece: ContentPiece }) {
  return (
    <li className="draft">
      <div className="draft-top"><span className="eyebrow">{piece.channel} · {piece.format}</span></div>
      <strong className="piece-title">{piece.title}</strong>
      <p className="draft-text piece-body">{piece.body}</p>
      <Facts claimsUsed={piece.claimsUsed} unapproved={piece.unapproved} />
      <div className="draft-actions"><CopyButton text={piece.body} label="Copy" /></div>
    </li>
  );
}

function ContentResult({ result }: { result: ContentResearch }) {
  const { hero } = result;
  return (
    <>
      <RunMetaLine meta={result} extra={result.focus ? `focus: ${result.focus}` : undefined} />

      <section className="card hero-piece">
        <div className="hero-piece-head">
          <span className="hero-piece-label">Your piece for this week</span>
          <span className="muted">{hero.channel} · {hero.format}</span>
        </div>
        <h2>{hero.title}</h2>
        <p className="hero-hook">{hero.hook}</p>
        <p className="piece-body">{hero.body}</p>
        <dl className="hero-why">
          <div><dt>Call to action</dt><dd>{hero.callToAction}</dd></div>
          <div><dt>Rides on</dt><dd>{hero.ridesOn}</dd></div>
          <div><dt>Why it should work</dt><dd>{hero.whyItShouldWork}</dd></div>
        </dl>
        <Facts claimsUsed={hero.claimsUsed} unapproved={hero.unapproved} />
        <div className="draft-actions"><CopyButton text={`${hero.body}\n\n${hero.callToAction}`} label="Copy the piece" /></div>
      </section>

      {result.pieces.length ? (
        <section className="card">
          <div className="card-header"><div><h2>Built around it</h2><p>The same idea, made for each channel.</p></div></div>
          <ul className="draft-list">{result.pieces.map((piece) => <Piece key={`${piece.channel}-${piece.title}`} piece={piece} />)}</ul>
        </section>
      ) : null}

      {result.plan.length ? (
        <section className="card">
          <div className="card-header"><div><h2>This week&rsquo;s posting plan</h2></div></div>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Day</th><th>Where</th><th>What</th></tr></thead>
              <tbody>{result.plan.map((row, index) => <tr key={index}><td>{row.day}</td><td>{row.channel}</td><td>{row.piece}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      ) : null}

      <div className="dash-grid halves">
        <section className="card">
          <div className="card-header"><div><h2>Trending now</h2><p>What your buyers are engaging with.</p></div></div>
          <ul className="found-list">
            {result.trends.map((trend) => (
              <li key={trend.title}>
                <span className="trend-platform">{trend.platform}</span>
                <strong>{trend.title}</strong>
                <p>{trend.what}</p>
                <p className="muted">Why it works: {trend.whyItWorks}</p>
                <LinkOut href={trend.link} />
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <div className="card-header"><div><h2>What competitors are posting</h2><p>To learn from, never to copy.</p></div></div>
          {result.competitorPosts.length ? (
            <ul className="found-list">
              {result.competitorPosts.map((post, index) => (
                <li key={index}>
                  <span className="trend-platform">{post.competitor} · {post.platform}</span>
                  <strong>{post.angle}</strong>
                  <p>{post.what}</p>
                  <p className="muted">Why it works: {post.whyItWorks}</p>
                  <LinkOut href={post.link} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="tool-body muted">No recent competitor posts were found.</p>
          )}
        </section>
      </div>

      {result.formats.length ? (
        <section className="card">
          <div className="card-header"><div><h2>Formats that work right now</h2></div></div>
          <ul className="found-list two">
            {result.formats.map((format) => <li key={format.name}><strong>{format.name}</strong><p>{format.why}</p></li>)}
          </ul>
        </section>
      ) : null}

      {result.sources.length ? (
        <details className="card sources">
          <summary>Sources the search used ({result.sources.length})</summary>
          <ul>{result.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></li>)}</ul>
        </details>
      ) : null}
    </>
  );
}
