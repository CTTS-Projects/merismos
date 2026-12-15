"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { runStream } from "@/lib/ndjson";
import type { CompetitorAdsResult } from "@/lib/research/competitor-ads-rules";
import { Progress, RunMetaLine } from "./shared";

/** Competitors' live Facebook and Instagram ads, from Meta's Ad Library. */
export function CompetitorAdsTool({ initial, live, hasCompetitors, metaConnected }: { initial: CompetitorAdsResult | null; live: boolean; hasCompetitors: boolean; metaConnected: boolean }) {
  const [result, setResult] = useState<CompetitorAdsResult | null>(initial);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setError(null);
    setProgress("Starting");
    try {
      setResult(await runStream<CompetitorAdsResult>("/api/research/competitor-ads", {}, setProgress));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Try again.");
    } finally {
      setProgress(null);
    }
  }

  const total = result?.competitors.reduce((sum, competitor) => sum + competitor.ads.length, 0) ?? 0;
  return (
    <section className="card competitor-ads">
      <div className="card-header">
        <div>
          <h2>Their ads on Facebook and Instagram right now</h2>
          <p>From Meta&rsquo;s public Ad Library. Ads that have run for a long time are usually the ones that work. Meta only lists everyday ads that were shown in the EU or UK, so a competitor who only advertises elsewhere shows none.</p>
        </div>
      </div>
      <div className="tool-body">
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {live && !hasCompetitors ? <p className="muted">Find your competitors above first. Then Merismos looks up their ads.</p> : null}
        {live && !metaConnected ? <p className="muted">Connect Facebook &amp; Instagram on <a href="/ads">Ads</a> first: Merismos reads the Ad Library with your own Meta login.</p> : null}
        <div className="tool-actions">
          <button className={`button${result ? "" : " button-primary"}`} type="button" disabled={progress !== null || (live && (!metaConnected || !hasCompetitors))} onClick={() => void run()}>
            {progress ? "Working…" : result ? "Look again" : "Look at their ads"}
            {progress ? null : <Icon name="arrowRight" size={16} />}
          </button>
          <span className="muted">{live ? "About a minute. Costs about 1 cent." : "You'll see an example until your AI key is added."}</span>
        </div>
        {progress ? <Progress message={progress} /> : null}
        {result ? <RunMetaLine meta={result} extra={`${total} live ad${total === 1 ? "" : "s"} found`} /> : null}
      </div>

      {result ? (
        <>
          {result.gaps.length ? (
            <div className="aifix-section">
              <h3>What none of them say, and you can</h3>
              <ul className="gap-list">{result.gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul>
            </div>
          ) : null}
          {result.competitors.map((competitor) => {
            const theme = result.themes.find((item) => item.competitor.toLowerCase() === competitor.name.toLowerCase());
            return (
              <div key={competitor.name} className="aifix-section competitor-ads-block">
                <h3>{competitor.name}</h3>
                {competitor.error ? <p className="muted">{competitor.error}</p> : competitor.ads.length === 0 ? <p className="muted">No live ads found under this name in the Ad Library.</p> : null}
                {theme ? <p>{theme.saying}</p> : null}
                {competitor.ads.length ? (
                  <ul className="library-ads">
                    {competitor.ads.map((ad) => (
                      <li key={ad.id}>
                        <div>
                          {ad.titles[0] ? <strong>{ad.titles[0]}</strong> : null}
                          {ad.bodies[0] ? <p>{ad.bodies[0]}</p> : null}
                          <small>{ad.days !== null ? `Running ${ad.days} day${ad.days === 1 ? "" : "s"}` : "Running"}{ad.platforms.length ? ` · ${ad.platforms.map((platform) => platform.charAt(0).toUpperCase() + platform.slice(1).toLowerCase()).join(", ")}` : ""}</small>
                        </div>
                        <a className="source-link" href={ad.libraryUrl} target="_blank" rel="noreferrer">See it<Icon name="external" size={12} /></a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
          <p className="muted pages-note">Use this to find your own angle. Don&rsquo;t copy their wording.</p>
        </>
      ) : null}
    </section>
  );
}
