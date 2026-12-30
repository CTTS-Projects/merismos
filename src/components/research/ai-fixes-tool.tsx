"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { SectionTitle, StatusPill } from "@/components/primitives";
import { runStream } from "@/lib/ndjson";
import type { AiFixesResult, PageFix } from "@/lib/research/ai-fixes-rules";
import { fixExtras, pageUpdatePrompt, type PublishedFix } from "@/lib/research/ai-fix-publishing";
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
    <section className="card ai-fixes" id="page-fixes">
      <div className="card-header">
        <div>
          <SectionTitle icon="fileText">Page fixes for AI search</SectionTitle>
          <p>Draft clearer openings using approved business facts.</p>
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
            {pages.map((page) => <PageFixItem key={page.url + result.createdAt} page={page} result={result} />)}
          </ul>
          <ShowAllButton total={result.pages.length} shown={3} open={allPages} onToggle={() => setAllPages((value) => !value)} />

          {result.faq.length ? (
            <div className="aifix-section">
              <h3>Questions and answers to add</h3>
              <p className="muted">Add these near the bottom of <strong>{result.pages[0]?.title ?? "your homepage"}</strong>. Each answer uses only approved facts.</p>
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
            <p className="muted">Paste this into the SEO or custom code settings for <strong>{result.pages[0]?.title ?? "your homepage"}</strong>. {result.faq.length ? "Publish the matching FAQ on the same page." : "It tells search engines who your business is."}</p>
            <details className="aifix-facts"><summary>View the code</summary><pre className="code-block">{result.schema}</pre></details>
          </div>
        </>
      ) : null}
    </section>
  );
}

function PageFixItem({ page, result }: { page: PageFix; result: AiFixesResult }) {
  const [checking, setChecking] = useState(false);
  const [published, setPublished] = useState<PublishedFix | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { faq, schema } = fixExtras(result, page);
  const prompt = pageUpdatePrompt(result, page);
  const filename = (result.company + "-" + page.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 85).replace(/^-|-$/g, "") || "merismos";

  async function checkPublished() {
    setError(null);
    setPublished(null);
    setChecking(true);
    try {
      const response = await fetch("/api/research/ai-fixes/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: page.url, runId: result.saved?.runId }),
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error ?? "We couldn’t check the published page. Try again.");
      }
      setPublished(await response.json() as PublishedFix);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We couldn’t check the published page. Try again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <li className="aifix-item">
      <div className="aifix-head">
        <a className="source-link" href={page.url} target="_blank" rel="noreferrer">{page.title}<Icon name="external" size={12} /></a>
        {page.backed ? null : <StatusPill label="Approve facts first" tone="neutral" />}
      </div>
      <p className="aifix-question">Answer &ldquo;{page.question}&rdquo;</p>
      <div className="aifix-block">
        <div className="aifix-label"><strong>{page.backed ? "New opening" : "Draft opening"}</strong>{page.backed ? <CopyButton text={page.opening} /> : null}</div>
        <p>{page.opening}</p>
        {page.backed ? null : <small className="muted">Approve supporting facts in <a className="text-link" href="/knowledge">Business profile</a>, then write the fixes again before using this draft.</small>}
      </div>
      <details className="aifix-instructions">
        <summary><Icon name="chevronDown" size={15} />How to make this update</summary>
        <ol>
          <li>Open this page in your website editor. {page.backed ? "Replace the first paragraph under the main heading with the new opening." : "Review the draft after confirming the facts it needs."}</li>
          {page.numbers.length ? <li>Put each figure next to the claim it supports. Supply a real figure for anything marked &ldquo;Publish&rdquo; before adding it.
            <ul>{page.numbers.map((number, index) => <li key={index}>{number}</li>)}</ul>
          </li> : null}
          {page.author ? <li>{page.author}</li> : null}
          {page.other ? <li>{page.other}</li> : null}
          {faq.length ? <li>Add the questions and answers below as a visible FAQ near the bottom of the page.</li> : null}
          {schema ? <li>Add the schema markup below in this page&rsquo;s SEO or custom code settings. If you already have equivalent markup, update it there.</li> : null}
          <li>Preview on desktop and mobile, then publish. Use the checker below to look for the published copy.</li>
        </ol>
        {page.facts.length ? (
          <details className="aifix-facts">
            <summary>Approved facts used ({page.facts.length})</summary>
            <ul>{page.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
          </details>
        ) : null}
      </details>
      <div className="aifix-actions">
        <CopyButton text={prompt} label="Copy update prompt" />
        <a className="button button-small" href={"data:text/plain;charset=utf-8," + encodeURIComponent(prompt)} download={filename + "-update.txt"}>Download prompt</a>
        {page.backed || schema ? (
          <button type="button" className="button button-small" disabled={checking} onClick={() => void checkPublished()}>
            <Icon name="checkCircle" size={14} />{checking ? "Checking…" : published ? "Check again" : "Check published page"}
          </button>
        ) : null}
      </div>
      {checking ? <Progress message="Reading the public page" /> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {published ? (
        <div className="aifix-checks" role="status">
          <strong>{published.example ? "Example check" : "Published-page check"}</strong>
          <ul>
            {published.checks.map((check) => (
              <li key={check.label}><Icon name={check.found ? "checkCircle" : "alert"} size={15} /><span>{check.label}</span><span className="muted">{check.found ? "Found" : "Not found"}</span></li>
            ))}
          </ul>
          <small className="muted">{published.example ? "Sample results show how the checker works." : "Checks the public page for the saved wording and markup. Review layout, figures and byline in your browser."}</small>
        </div>
      ) : null}
    </li>
  );
}
