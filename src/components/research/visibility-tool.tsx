"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { EmptyState, MetricCard, StatusPill } from "@/components/primitives";
import { runStream } from "@/lib/ndjson";
import type { Engine, VisibilityResult } from "@/lib/research/types";
import { Bar, CopyButton, Progress, RunMetaLine, pct } from "./shared";

const ENGINE_NAMES: Record<Engine, string> = { claude: "Claude", chatgpt: "ChatGPT", perplexity: "Perplexity" };
const MAX_QUESTIONS = 30;

export function VisibilityTool({
  initial,
  defaults,
  engines,
  live,
  llmsTxt,
}: {
  initial: VisibilityResult | null;
  defaults: { brand: string; domain: string; competitors: string[]; questions: string[] };
  engines: Record<Engine, boolean>;
  live: boolean;
  llmsTxt: string | null;
}) {
  const [brand, setBrand] = useState(defaults.brand);
  const [domain, setDomain] = useState(defaults.domain);
  const [competitors, setCompetitors] = useState(defaults.competitors.join(", "));
  const [questions, setQuestions] = useState(defaults.questions.join("\n"));
  const [result, setResult] = useState<VisibilityResult | null>(initial);
  const [progress, setProgress] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const questionList = questions.split("\n").map((line) => line.trim()).filter((line) => line.length >= 5);
  const engineCount = Object.values(engines).filter(Boolean).length;

  async function draft() {
    setDrafting(true);
    setError(null);
    try {
      const response = await fetch("/api/research/questions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ company: brand }) });
      const data = (await response.json()) as { questions?: string[]; error?: string };
      if (!response.ok || !data.questions) throw new Error(data.error ?? "Couldn't draft questions.");
      setQuestions(data.questions.join("\n"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't draft questions.");
    } finally {
      setDrafting(false);
    }
  }

  async function run() {
    if (!brand.trim() || !domain.trim()) return setError("Add your brand name and website.");
    if (questionList.length === 0) return setError("Add at least one question, one per line.");
    if (questionList.length > MAX_QUESTIONS) return setError(`Up to ${MAX_QUESTIONS} questions per run.`);
    setError(null);
    setProgress("Starting");
    try {
      const payload = { brand, domain, questions: questionList, competitors: competitors.split(",").map((name) => name.trim()).filter(Boolean) };
      setResult(await runStream<VisibilityResult>("/api/research/visibility", payload, setProgress));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The check failed.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <section className="card tool-input">
        <div className="card-header">
          <div><h2>Questions your buyers ask</h2><p>Each question goes to every assistant below with web search on. Answers are scored for whether you&rsquo;re named and whether your site is cited.</p></div>
          <button type="button" className="button" onClick={() => void draft()} disabled={drafting || progress !== null}>
            <Icon name="filePlus" size={15} />{drafting ? "Drafting…" : "Draft questions"}
          </button>
        </div>
        <div className="tool-body">
          <div className="field-row">
            <label className="field"><span>Your brand</span><input value={brand} onChange={(event) => setBrand(event.target.value)} placeholder="Acme" /></label>
            <label className="field"><span>Your website</span><input value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="acme.com" /></label>
          </div>
          <label className="field"><span>Competitor names (comma-separated)</span><input value={competitors} onChange={(event) => setCompetitors(event.target.value)} placeholder="Rival One, Rival Two" /></label>
          <label className="field">
            <span>Questions, one per line ({questionList.length} of {MAX_QUESTIONS})</span>
            <textarea rows={8} value={questions} onChange={(event) => setQuestions(event.target.value)} placeholder={"best tool for chasing late invoices\nhow do I get clients to pay on time"} />
          </label>
          <ul className="engine-list" aria-label="Assistants">
            {(Object.keys(ENGINE_NAMES) as Engine[]).map((engine) => (
              <li key={engine} className={engines[engine] ? "on" : ""}>
                <Icon name={engines[engine] ? "checkCircle" : "lock"} size={15} />
                {ENGINE_NAMES[engine]}
                {!engines[engine] ? <small>{engine === "chatgpt" ? "Add OPENAI_API_KEY" : "Add PERPLEXITY_API_KEY"}</small> : null}
              </li>
            ))}
          </ul>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <button className="button button-primary" type="button" onClick={() => void run()} disabled={progress !== null}>
              {progress ? "Working…" : `Ask ${engineCount} assistant${engineCount === 1 ? "" : "s"}`}
              {progress ? null : <Icon name="arrowRight" size={16} />}
            </button>
            <span className="muted">{live ? `Roughly $${(questionList.length * engineCount * 0.12).toFixed(2)} for ${questionList.length * engineCount} answers (estimate).` : "No Claude key: you'll see sample output."}</span>
          </div>
          {progress ? <Progress message={progress} /> : null}
        </div>
      </section>

      {result ? <VisibilityResults result={result} /> : (
        <section className="card">
          <EmptyState icon="eye" title="No visibility check yet" body="Draft or write the questions buyers ask, then run the check. Run it weekly with the same questions to see the trend." />
        </section>
      )}

      {llmsTxt ? (
        <section className="card">
          <div className="card-header">
            <div><h2>Your llms.txt draft</h2><p>A plain summary file for AI crawlers, built from your approved Business Twin. Publish it at <code>/llms.txt</code> on your site. It helps machines read your site; it doesn&rsquo;t guarantee citations.</p></div>
            <CopyButton text={llmsTxt} />
          </div>
          <pre className="code-block">{llmsTxt}</pre>
        </section>
      ) : null}
    </>
  );
}

function VisibilityResults({ result }: { result: VisibilityResult }) {
  const { summary } = result;
  return (
    <>
      <div className="result-head"><RunMetaLine meta={result} extra={`${summary.answers} answers from ${result.engines.map((engine) => ENGINE_NAMES[engine]).join(", ")}`} /></div>
      <div className="metric-grid">
        <MetricCard label="Named in answers" value={pct(summary.mentionRate)} note={`${result.brand} named`} icon="eye" />
        <MetricCard label="Your site cited" value={pct(summary.citationRate)} note={result.domain} icon="external" />
        <MetricCard label="Questions where rivals appear without you" value={String(summary.gaps.length)} note="See gaps below" icon="crosshair" />
      </div>
      <div className="theme-columns">
        <section className="card">
          <div className="card-header"><div><h2>Who gets named</h2><p>Share of answers naming each brand.</p></div></div>
          <ul className="share-list">
            {summary.brands.map((brand) => (
              <li key={brand.name} className={brand.isYou ? "you" : ""}>
                <span>{brand.name}{brand.isYou ? " (you)" : ""}</span>
                <Bar value={brand.mentionRate} />
                <strong>{pct(brand.mentionRate)}</strong>
              </li>
            ))}
          </ul>
          {summary.byEngine.length > 1 ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Assistant</th><th>Answers</th><th>Named</th><th>Cited</th></tr></thead>
                <tbody>{summary.byEngine.map((row) => <tr key={row.engine}><td>{ENGINE_NAMES[row.engine]}</td><td>{row.answers}</td><td>{pct(row.mentionRate)}</td><td>{pct(row.citationRate)}</td></tr>)}</tbody>
              </table>
            </div>
          ) : null}
        </section>
        <section className="card">
          <div className="card-header"><div><h2>Sources AI assistants cite</h2><p>Pages that earn citations tend to answer directly in the first paragraph, show original numbers and name an author.</p></div></div>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Site</th><th>Answers citing it</th></tr></thead>
              <tbody>{summary.topDomains.map((row) => <tr key={row.domain}><td className={row.isYou ? "table-primary" : ""}>{row.domain}{row.isYou ? " (you)" : ""}</td><td>{row.citations}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      </div>
      {summary.gaps.length ? (
        <section className="card">
          <div className="card-header"><div><h2>Gaps: rivals named, you&rsquo;re not</h2><p>Start with these. Each one is a page to write or improve.</p></div></div>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Question</th><th>Assistant</th><th>Named instead</th></tr></thead>
              <tbody>{summary.gaps.map((gap, index) => <tr key={index}><td className="table-primary">{gap.question}</td><td>{ENGINE_NAMES[gap.engine]}</td><td>{gap.competitors.join(", ")}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      ) : null}
      <section className="card">
        <div className="card-header"><div><h2>Every answer</h2><p>What each assistant said. API answers can differ from what people see in the apps.</p></div></div>
        <div className="answer-list">
          {result.answers.map((answer, index) => (
            <details key={index} className="answer">
              <summary>
                <span className="answer-question">{answer.question}</span>
                <span className="answer-tags">
                  <span className="muted">{ENGINE_NAMES[answer.engine]}</span>
                  {answer.error ? <StatusPill label="No answer" tone="neutral" /> : answer.youMentioned ? <StatusPill label="Named" tone="accent" /> : <StatusPill label="Not named" tone="neutral" />}
                  {answer.youCited ? <StatusPill label="Cited" tone="strong" /> : null}
                </span>
              </summary>
              {answer.error ? <p className="muted">{answer.error}</p> : <p className="answer-text">{answer.answer}</p>}
              {answer.citations.length ? (
                <ul className="citation-list">
                  {answer.citations.slice(0, 8).map((citation) => (
                    <li key={citation.url}><a className="source-link" href={citation.url} target="_blank" rel="noreferrer">{citation.title || citation.url}<Icon name="external" size={12} /></a></li>
                  ))}
                </ul>
              ) : null}
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
