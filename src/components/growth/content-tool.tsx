"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { CopyButton, Progress, RunMetaLine } from "@/components/research/shared";
import { CONTENT_PLATFORMS, type ContentFilters, type ContentPiece, type ContentPlatform, type ContentResearch } from "@/lib/growth/types";
import { runStream } from "@/lib/ndjson";

/**
 * Content: find what's working in the market right now (trending and viral
 * posts, competitors' content), then one standout piece made for this
 * business and a week of pieces built around it.
 */
const MAX_COMPETITORS = 6;

export function ContentTool({ initial, live, known }: { initial: ContentResearch | null; live: boolean; known: string[] }) {
  const [result, setResult] = useState<ContentResearch | null>(initial);
  const [focus, setFocus] = useState(initial?.focus ?? "");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Everyone Merismos knows about is listed; the last run's picks start ticked.
  const [options, setOptions] = useState<string[]>(() => [...new Set([...(initial?.filters?.competitors ?? []), ...known])].slice(0, 12));
  const [picked, setPicked] = useState<string[]>(() => (initial?.filters?.competitors?.length ? initial.filters.competitors : known).slice(0, MAX_COMPETITORS));
  const [adding, setAdding] = useState("");
  const [platforms, setPlatforms] = useState<ContentPlatform[]>(initial?.filters?.platforms ?? [...CONTENT_PLATFORMS]);
  const [days, setDays] = useState<ContentFilters["days"]>(initial?.filters?.days ?? 30);

  function togglePick(name: string) {
    if (picked.includes(name)) setPicked(picked.filter((item) => item !== name));
    else if (picked.length >= MAX_COMPETITORS) setError(`Watch up to ${MAX_COMPETITORS} competitors at a time. Untick one first.`);
    else {
      setError(null);
      setPicked([...picked, name]);
    }
  }

  function addCompetitor() {
    const name = adding.trim();
    if (!name) return;
    if (!options.includes(name)) setOptions([...options, name]);
    if (!picked.includes(name) && picked.length < MAX_COMPETITORS) setPicked([...picked, name]);
    setAdding("");
  }

  function togglePlatform(platform: ContentPlatform) {
    setPlatforms(platforms.includes(platform) ? platforms.filter((item) => item !== platform) : [...platforms, platform]);
  }

  async function run() {
    if (platforms.length === 0) {
      setError("Pick at least one place to look.");
      return;
    }
    setError(null);
    setProgress("Starting");
    try {
      setResult(await runStream<ContentResearch>("/api/content", { focus, competitors: picked, platforms, days }, setProgress));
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
          <fieldset className="filter-group">
            <legend>Competitors to watch <em>(up to {MAX_COMPETITORS})</em></legend>
            {options.length ? (
              <div className="toggle-chips">
                {options.map((name) => (
                  <button key={name} type="button" className={picked.includes(name) ? "toggle-chip is-on" : "toggle-chip"} aria-pressed={picked.includes(name)} onClick={() => togglePick(name)}>
                    {picked.includes(name) ? <Icon name="check" size={13} strokeWidth={2.6} /> : null}{name}
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted">None yet. Add one below, or leave it empty and Merismos finds the closest ones.</p>
            )}
            <div className="add-row">
              <input value={adding} maxLength={120} placeholder="Add a competitor, e.g. rival.com" aria-label="Add a competitor" onChange={(event) => setAdding(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCompetitor(); } }} />
              <button type="button" className="button button-small" onClick={addCompetitor}><Icon name="plus" size={14} />Add</button>
            </div>
          </fieldset>
          <fieldset className="filter-group">
            <legend>Where to look</legend>
            <div className="toggle-chips">
              {CONTENT_PLATFORMS.map((platform) => (
                <button key={platform} type="button" className={platforms.includes(platform) ? "toggle-chip is-on" : "toggle-chip"} aria-pressed={platforms.includes(platform)} onClick={() => togglePlatform(platform)}>
                  {platforms.includes(platform) ? <Icon name="check" size={13} strokeWidth={2.6} /> : null}{platform}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="filter-row">
            <label className="field">
              <span>How recent</span>
              <select value={days} onChange={(event) => setDays(Number(event.target.value) as ContentFilters["days"])}>
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
                <option value={90}>Last 90 days</option>
              </select>
            </label>
            <label className="field field-grow">
              <span>Focus on a product or topic <em>(optional)</em></span>
              <input value={focus} maxLength={200} placeholder="e.g. our new annual plan" onChange={(event) => setFocus(event.target.value)} />
            </label>
          </div>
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
