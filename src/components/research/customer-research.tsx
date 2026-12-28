"use client";

import { ActionButton } from "@/components/action-button";
import { useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/primitives";
import { runStream } from "@/lib/ndjson";
import type { CustomerResearch, CustomerTheme } from "@/lib/research/types";
import { CopyButton, Progress, QuoteMark, RunMetaLine, ShowAllButton, pct } from "./shared";

const MAX_FILE_BYTES = 3_000_000;
const SHOWN = 3;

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
        setError(`${file.name}: PDFs don't work yet. Save it as a CSV or text file instead.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`${file.name} is too big (over 3 MB). Split it into smaller files.`);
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
      setError(caught instanceof Error ? caught.message : "Something went wrong. Try again.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <section className="card tool-input">
        <div className="card-header">
          <div>
            <h2>Add what customers have said</h2>
            <p>Reviews, emails, call notes or support messages. The more, the better: 50 or more works well.</p>
          </div>
        </div>
        <div className="tool-body">
          <label className="file-drop">
            <input ref={input} type="file" multiple accept=".csv,.tsv,.txt,.md,text/csv,text/plain" onChange={(event) => void addFiles(event.target.files)} />
            <Icon name="upload" size={18} />
            <span><strong>Choose files</strong> (CSV or text)</span>
            <small>Tip: most review sites (G2, Capterra, Trustpilot) let you download your reviews as a CSV.</small>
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
            <span>Or paste text here</span>
            <textarea rows={4} value={pasted} onChange={(event) => setPasted(event.target.value)} placeholder="Paste reviews or notes. Leave an empty line between each one." />
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <ActionButton className="button button-primary" onClick={() => void run()} busy={progress !== null} busyLabel="Reading customer feedback…">
              Find what customers say <Icon name="arrowRight" size={16} />
            </ActionButton>
            <span className="muted">{live ? "Takes 1–3 minutes. Costs about $0.05–0.50." : "You'll see an example until your AI key is added."}</span>
          </div>
          {progress ? <Progress message={progress} /> : null}
        </div>
      </section>

      {result ? <CustomerResults result={result} /> : (
        <section className="card">
          <EmptyState icon="quote" title="Nothing here yet" body="Add what customers have said above. You'll see what they complain about, why they buy, and ready-made lines for your ads." />
        </section>
      )}
    </>
  );
}

function CustomerResults({ result }: { result: CustomerResearch }) {
  const [allHooks, setAllHooks] = useState(false);
  const hooks = allHooks ? result.hooks : result.hooks.slice(0, 8);
  return (
    <>
      <div className="result-head"><RunMetaLine meta={result} extra={`${result.itemsRead} comments read`} /></div>
      <div className="theme-columns">
        <ThemeList title="What customers complain about" themes={result.complaints} total={result.itemsRead} />
        <ThemeList title="Why customers buy" themes={result.reasonsToBuy} total={result.itemsRead} />
      </div>
      <section className="card">
        <div className="card-header">
          <div><h2>Lines you can use in ads and emails</h2><p>Written in your customers&rsquo; own words.</p></div>
          <CopyButton text={result.hooks.map((hook) => hook.text).join("\n")} label="Copy all" />
        </div>
        <ul className="hook-list">
          {hooks.map((hook, index) => (
            <li key={`${hook.text}-${index}`}>
              <strong>{hook.text}</strong>
              {hook.quote ? <small>Based on: &ldquo;{hook.quote.quote}&rdquo;</small> : null}
            </li>
          ))}
        </ul>
        <ShowAllButton total={result.hooks.length} shown={8} open={allHooks} onToggle={() => setAllHooks((value) => !value)} />
      </section>
      {result.phrases.length ? (
        <section className="card">
          <div className="card-header"><div><h2>Words customers use a lot</h2></div></div>
          <div className="tool-body"><ul className="chip-list">{result.phrases.map((phrase) => <li key={phrase} className="chip">&ldquo;{phrase}&rdquo;</li>)}</ul></div>
        </section>
      ) : null}
    </>
  );
}

function ThemeList({ title, themes, total }: { title: string; themes: CustomerTheme[]; total: number }) {
  const [open, setOpen] = useState(false);
  const shown = open ? themes : themes.slice(0, SHOWN);
  return (
    <section className="card">
      <div className="card-header"><div><h2>{title}</h2></div></div>
      <ol className="theme-list">
        {shown.map((theme, index) => (
          <li key={theme.title} className="theme">
            <div className="theme-top">
              <strong>{index + 1}. {theme.title}</strong>
              <span className="muted nowrap">{theme.mentions} of {total} ({pct(theme.share)})</span>
            </div>
            <p>{theme.summary}</p>
            {theme.quotes[0] ? (
              <blockquote className="quote-line">
                <span>&ldquo;{theme.quotes[0].quote}&rdquo;</span>
                <QuoteMark verified={theme.quotes[0].verified} />
              </blockquote>
            ) : null}
          </li>
        ))}
        {themes.length === 0 ? <li className="theme muted">Nothing clear came up.</li> : null}
      </ol>
      <ShowAllButton total={themes.length} shown={SHOWN} open={open} onToggle={() => setOpen((value) => !value)} />
    </section>
  );
}
