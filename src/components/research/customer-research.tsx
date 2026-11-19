"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/primitives";
import { runStream } from "@/lib/ndjson";
import type { CustomerResearch, CustomerTheme } from "@/lib/research/types";
import { Bar, CopyButton, Progress, QuoteMark, RunMetaLine, pct } from "./shared";

const MAX_FILE_BYTES = 3_000_000;

type Picked = { name: string; size: number; text: string };

export function CustomerResearchTool({ initial, live }: { initial: CustomerResearch | null; live: boolean }) {
  const [files, setFiles] = useState<Picked[]>([]);
  const [pasted, setPasted] = useState("");
  const [result, setResult] = useState<CustomerResearch | null>(initial);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function addFiles(list: FileList | null) {
    if (!list) return;
    setError(null);
    const next: Picked[] = [];
    for (const file of Array.from(list)) {
      if (/\.pdf$/i.test(file.name)) {
        setError(`${file.name}: PDFs aren't supported yet. Export it as CSV or text.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`${file.name} is over 3 MB. Split it or export fewer rows.`);
        continue;
      }
      next.push({ name: file.name, size: file.size, text: await file.text() });
    }
    setFiles((current) => [...current, ...next].slice(0, 20));
    if (input.current) input.current.value = "";
  }

  async function run() {
    const payload = [...files.map((file) => ({ name: file.name, text: file.text })), ...(pasted.trim() ? [{ name: "Pasted text", text: pasted }] : [])];
    if (payload.length === 0) {
      setError("Add a file or paste some text first.");
      return;
    }
    setError(null);
    setProgress("Sending");
    try {
      setResult(await runStream<CustomerResearch>("/api/research/customers", { files: payload }, setProgress));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The research failed.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <section className="card tool-input">
        <div className="card-header">
          <div>
            <h2>Customer evidence</h2>
            <p>Review exports (G2, Capterra, Trustpilot), call transcripts, support tickets or win/loss notes. CSV or text.</p>
          </div>
        </div>
        <div className="tool-body">
          <label className="file-drop">
            <input ref={input} type="file" multiple accept=".csv,.tsv,.txt,.md,text/csv,text/plain" onChange={(event) => void addFiles(event.target.files)} />
            <Icon name="upload" size={18} />
            <span><strong>Choose files</strong> or drop them here</span>
            <small>Up to 20 files, 3 MB each. Read in your browser and sent once for this run.</small>
          </label>
          {files.length ? (
            <ul className="file-list">
              {files.map((file, index) => (
                <li key={`${file.name}-${index}`}>
                  <Icon name="fileText" size={15} />
                  <span>{file.name}</span>
                  <small>{Math.max(1, Math.round(file.size / 1024))} KB</small>
                  <button type="button" className="icon-button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}>
                    <Icon name="trash" size={15} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <label className="field">
            <span>Or paste text</span>
            <textarea rows={5} value={pasted} onChange={(event) => setPasted(event.target.value)} placeholder="Paste reviews or notes. Leave a blank line between each one." />
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <button className="button button-primary" type="button" onClick={() => void run()} disabled={progress !== null}>
              {progress ? "Working…" : "Find themes"}
              {progress ? null : <Icon name="arrowRight" size={16} />}
            </button>
            <span className="muted">{live ? "About $0.10–0.50 per run, depending on how much you add." : "No Claude key: you'll see sample output."}</span>
          </div>
          {progress ? <Progress message={progress} /> : null}
        </div>
      </section>

      {result ? <CustomerResults result={result} /> : (
        <section className="card">
          <EmptyState icon="quote" title="No customer research yet" body="Add what customers have written. Merismos finds the ten most common complaints and reasons to buy, and writes hooks in their own words. Every quote is checked against the original." />
        </section>
      )}
    </>
  );
}

function CustomerResults({ result }: { result: CustomerResearch }) {
  return (
    <>
      <div className="result-head">
        <RunMetaLine meta={result} extra={`${result.itemsRead}${result.itemsRead < result.itemsTotal ? ` of ${result.itemsTotal} (evenly sampled)` : ""} items from ${result.sources.length} source${result.sources.length === 1 ? "" : "s"}`} />
      </div>
      <div className="theme-columns">
        <ThemeList title="Top complaints" themes={result.complaints} total={result.itemsRead} />
        <ThemeList title="Top reasons to buy" themes={result.reasonsToBuy} total={result.itemsRead} />
      </div>
      {result.phrases.length ? (
        <section className="card">
          <div className="card-header"><div><h2>Phrases customers repeat</h2><p>Use these words in ads, pages and emails.</p></div></div>
          <div className="tool-body"><ul className="chip-list">{result.phrases.map((phrase) => <li key={phrase} className="chip">&ldquo;{phrase}&rdquo;</li>)}</ul></div>
        </section>
      ) : null}
      <section className="card">
        <div className="card-header">
          <div><h2>Hooks in customers&rsquo; words</h2><p>{result.hooks.length} opening lines for ads and emails. Each one keeps the quote it came from.</p></div>
          <CopyButton text={result.hooks.map((hook) => hook.text).join("\n")} label="Copy all" />
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Hook</th><th>Theme</th><th>From</th></tr></thead>
            <tbody>
              {result.hooks.map((hook, index) => (
                <tr key={`${hook.text}-${index}`}>
                  <td className="table-primary">{hook.text}</td>
                  <td className="muted">{hook.theme}</td>
                  <td>{hook.quote ? <div className="claim-cell"><span className="quote-text">&ldquo;{hook.quote.quote}&rdquo;</span><QuoteMark verified={hook.quote.verified} /></div> : <span className="muted">No quote</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function ThemeList({ title, themes, total }: { title: string; themes: CustomerTheme[]; total: number }) {
  return (
    <section className="card">
      <div className="card-header"><div><h2>{title}</h2><p>Counted from the items Claude linked to each theme.</p></div></div>
      <ol className="theme-list">
        {themes.map((theme) => (
          <li key={theme.title} className="theme">
            <div className="theme-top">
              <strong>{theme.title}</strong>
              <span className="muted nowrap">at least {theme.mentions} of {total} · {pct(theme.share)}</span>
            </div>
            <Bar value={theme.share} />
            <p>{theme.summary}</p>
            {theme.quotes.map((quote, index) => (
              <blockquote key={index} className="quote-line">
                <span>&ldquo;{quote.quote}&rdquo;</span>
                <small>{quote.source} · {quote.itemId}</small>
                <QuoteMark verified={quote.verified} />
              </blockquote>
            ))}
          </li>
        ))}
        {themes.length === 0 ? <li className="theme muted">No clear themes found.</li> : null}
      </ol>
    </section>
  );
}
