"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import { runStream } from "@/lib/ndjson";
import type { AiFixesResult } from "@/lib/research/ai-fixes-rules";
import { CopyButton, Progress, RunMetaLine, ShowAllButton } from "./shared";

/** Page fixes for AI search: what to change on each important page so assistants can quote it. */
export function AiFixesTool({ initial, live }: { initial: AiFixesResult | null; live: boolean }) {
  const [result, setResult] = useState<AiFixesResult | null>(initial);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [allPages, setAllPages] = useState(false);

  async function run() {
    setError(null);
    setProgress("Starting");
    try {
      setResult(await runStream<AiFixesResult>("/api/research/ai-fixes", {}, setProgress));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Try again.");
    } finally {
      setProgress(null);
    }
  }

  const pages = result ? (allPages ? result.pages : result.pages.slice(0, 3)) : [];
  return (
    <section className="card ai-fixes">
      <div className="card-header">
        <div>
          <h2>Make your pages easy for AI to quote</h2>
          <p>AI assistants quote pages that answer the buyer&rsquo;s question in the first lines, show real numbers and say who wrote them. This writes those changes for your main pages, using only facts you approved.</p>
        </div>
      </div>
      <div className="tool-body">
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="tool-actions">
          <button className={`button ${result ? "" : "button-primary"}`} type="button" onClick={() => void run()} disabled={progress !== null}>
            {progress ? "Working…" : result ? "Write them again" : "Write page fixes"}
            {progress ? null : <Icon name="arrowRight" size={16} />}
          </button>
          <span className="muted">{live ? "Takes about a minute. Costs about 5–15 cents." : "You'll see an example until your AI key is added."}</span>
        </div>
        {progress ? <Progress message={progress} /> : null}
        {result ? <RunMetaLine meta={result} extra={`from ${result.basedOn.join(", ")}`} /> : null}
      </div>

      {result ? (
        <>
          {result.pages.length === 0 ? <p className="muted ai-fixes-empty">No fixes came back for your pages. Try again.</p> : null}
          <ul className="aifix-list">
            {pages.map((page) => (
              <li key={page.url} className="aifix-item">
                <div className="aifix-head">
                  <a className="source-link" href={page.url} target="_blank" rel="noreferrer">{page.title}<Icon name="external" size={12} /></a>
                  {page.backed ? null : <StatusPill label="Approve facts first" tone="neutral" />}
                </div>
                <p className="aifix-question">Should answer: &ldquo;{page.question}&rdquo;</p>
                <div className="aifix-block">
                  <div className="aifix-label"><strong>New opening</strong><CopyButton text={page.opening} /></div>
                  <p>{page.opening}</p>
                  {page.backed ? null : <small className="muted">This doesn&rsquo;t rest on any approved fact yet. Check every claim in it, or approve facts in step 1 and write the fixes again.</small>}
                </div>
                {page.numbers.length ? (
                  <div className="aifix-block">
                    <strong>Numbers to show</strong>
                    <ul>{page.numbers.map((number) => <li key={number}>{number}</li>)}</ul>
                  </div>
                ) : null}
                <div className="aifix-block"><strong>Who wrote it</strong><p>{page.author}</p></div>
                {page.other ? <div className="aifix-block"><strong>Also</strong><p>{page.other}</p></div> : null}
                {page.facts.length ? (
                  <details className="aifix-facts">
                    <summary>Approved facts used ({page.facts.length})</summary>
                    <ul>{page.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
          <ShowAllButton total={result.pages.length} shown={3} open={allPages} onToggle={() => setAllPages((value) => !value)} />

          {result.faq.length ? (
            <div className="aifix-section">
              <h3>Questions and answers to add</h3>
              <p className="muted">Put these on your website as a short FAQ. Each answer uses only approved facts.</p>
              <ul className="fact-rows">
                {result.faq.map((item) => (
                  <li key={item.question} className="fact-row"><div><strong>{item.question}</strong><small>{item.answer}</small></div></li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="aifix-section">
            <div className="aifix-label">
              <h3>Schema markup</h3>
              <CopyButton text={result.schema} />
            </div>
            <p className="muted">Ask whoever runs your website to paste this into the page&rsquo;s head. It tells AI and search engines who you are{result.faq.length ? " and what your FAQ says" : ""}. Put the FAQ on the page too: the markup must match what visitors see.</p>
            <pre className="code-block">{result.schema}</pre>
          </div>
        </>
      ) : null}
    </section>
  );
}
