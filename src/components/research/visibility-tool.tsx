"use client";

import { ActionButton } from "@/components/action-button";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import { EmptyState, StatusPill } from "@/components/primitives";
import { runStream } from "@/lib/ndjson";
import type { Engine, VisibilityResult } from "@/lib/research/types";
import { Bar, CopyButton, Progress, RunMetaLine, ShowAllButton, pct } from "./shared";

const ENGINE_NAMES: Record<Engine, string> = { claude: "Claude", grok: "Grok" };
const MAX_QUESTIONS = 30;

export function VisibilityTool({
  initial,
  defaults,
  engines,
  live,
  llmsTxt,
  fixes,
}: {
  initial: VisibilityResult | null;
  defaults: { brand: string; domain: string; competitors: string[]; questions: string[] };
  engines: Record<Engine, boolean>;
  live: boolean;
  llmsTxt: string | null;
  /** Page fixes for AI search, shown under the results. */
  fixes?: ReactNode;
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
  // Measured per answer with web search: Claude about $0.10, Grok about $0.04.
  const costPerQuestion = (engines.claude ? 0.1 : 0) + (engines.grok ? 0.05 : 0);

  async function draft() {
    setDrafting(true);
    setError(null);
    try {
      const response = await fetch("/api/research/questions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ company: brand }) });
      const data = (await response.json()) as { questions?: string[]; error?: string };
      if (!response.ok || !data.questions) throw new Error(data.error ?? "Couldn't write questions. Try again.");
      setQuestions(data.questions.join("\n"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't write questions. Try again.");
    } finally {
      setDrafting(false);
    }
  }

  async function run() {
    if (!brand.trim() || !domain.trim()) return setError("Add your business name and website.");
    if (questionList.length === 0) return setError("Add at least one question first, or press “Write questions for me”.");
    if (questionList.length > MAX_QUESTIONS) return setError(`Up to ${MAX_QUESTIONS} questions at a time.`);
    setError(null);
    setProgress("Starting");
    try {
      const payload = { brand, domain, questions: questionList, competitors: competitors.split(",").map((name) => name.trim()).filter(Boolean) };
      setResult(await runStream<VisibilityResult>("/api/research/visibility", payload, setProgress));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Try again.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <section className="card tool-input">
        <div className="card-header"><div><h2>Set up the check</h2><p>We ask AI assistants the questions your buyers ask, then count how often you come up.</p></div></div>
        <div className="tool-body">
          <div className="field-row">
            <label className="field"><span>Your business name</span><input value={brand} onChange={(event) => setBrand(event.target.value)} placeholder="Acme" /></label>
            <label className="field"><span>Your website</span><input value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="acme.com" /></label>
          </div>
          <label className="field"><span>Competitors to watch for (separate with commas)</span><input value={competitors} onChange={(event) => setCompetitors(event.target.value)} placeholder="Rival One, Rival Two" /></label>

          <div className="question-box">
            <div className="question-head">
              <strong>Questions to ask ({questionList.length})</strong>
              <ActionButton className="button button-small" onClick={() => void draft()} busy={drafting} busyLabel="Writing questions…" disabled={progress !== null}>
                <Icon name="filePlus" size={14} />{questionList.length ? "Write new questions for me" : "Write questions for me"}
              </ActionButton>
            </div>
            <details open={questionList.length === 0}>
              <summary>See or edit the questions</summary>
              <label className="field">
                <span className="sr-only">Questions, one per line</span>
                <textarea rows={8} value={questions} onChange={(event) => setQuestions(event.target.value)} placeholder={"best tool for chasing late invoices\nhow do I get clients to pay on time"} />
              </label>
              <small className="muted">One question per line, up to {MAX_QUESTIONS}. Write them the way a buyer would type them.</small>
            </details>
          </div>

          <p className="muted engine-line">
            {askLine(engines)}
          </p>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <ActionButton className="button button-primary" onClick={() => void run()} busy={progress !== null} busyLabel="Checking AI answers…" disabled={drafting}>
              Run the check <Icon name="arrowRight" size={16} />
            </ActionButton>
            <span className="muted">{live ? `Takes a few minutes. Costs about $${Math.max(0.05, questionList.length * costPerQuestion).toFixed(2)}.` : "You'll see an example until your AI key is added."}</span>
          </div>
          {progress ? <Progress message={progress} /> : null}
        </div>
      </section>

      {result ? <VisibilityResults result={result} /> : (
        <section className="card">
          <EmptyState icon="eye" title="No check yet" body="Press “Write questions for me”, then “Run the check”. Run it again each week with the same questions to see if you're improving." />
        </section>
      )}

      {fixes}

      {llmsTxt ? (
        <details className="card more-detail">
          <summary><span>Extra: a summary file that helps AI read your website (llms.txt)</span><Icon name="chevronDown" size={16} /></summary>
          <div className="tool-body">
            <p className="muted">Ask whoever runs your website to publish this at <code>yourwebsite.com/llms.txt</code>. It helps AI tools understand your business; it doesn&rsquo;t guarantee they&rsquo;ll recommend you.</p>
            <div><CopyButton text={llmsTxt} /></div>
          </div>
          <pre className="code-block">{llmsTxt}</pre>
        </details>
      ) : null}
    </>
  );
}

function VisibilityResults({ result }: { result: VisibilityResult }) {
  const { summary } = result;
  const [allGaps, setAllGaps] = useState(false);
  const mentioned = Math.round(summary.mentionRate * summary.answers);
  const cited = Math.round(summary.citationRate * summary.answers);
  const gaps = allGaps ? summary.gaps : summary.gaps.slice(0, 5);
  return (
    <>
      <div className="result-head"><RunMetaLine meta={result} extra={`${summary.answers} answers from ${result.engines.map((engine) => ENGINE_NAMES[engine]).join(" and ")}`} /></div>
      <div className="big-numbers">
        <div className="card big-number">
          <span>AI mentioned you in</span>
          <strong>{mentioned} of {summary.answers}</strong>
          <small>answers ({pct(summary.mentionRate)})</small>
        </div>
        <div className="card big-number">
          <span>AI linked to your website in</span>
          <strong>{cited} of {summary.answers}</strong>
          <small>answers ({pct(summary.citationRate)})</small>
        </div>
      </div>

      {summary.gaps.length ? (
        <section className="card">
          <div className="card-header"><div><h2>Where competitors came up instead of you</h2><p>These are the questions to work on first. A clear page on your website answering each one helps.</p></div></div>
          <ul className="fact-rows">
            {gaps.map((gap, index) => (
              <li key={index} className="fact-row">
                <div><strong>&ldquo;{gap.question}&rdquo;</strong><small>{ENGINE_NAMES[gap.engine]} suggested {gap.competitors.join(", ")}</small></div>
              </li>
            ))}
          </ul>
          <ShowAllButton total={summary.gaps.length} shown={5} open={allGaps} onToggle={() => setAllGaps((value) => !value)} />
        </section>
      ) : null}

      <section className="card">
        <div className="card-header"><div><h2>Who AI mentions most</h2></div></div>
        <ul className="share-list">
          {summary.brands.map((brand) => (
            <li key={brand.name} className={brand.isYou ? "you" : ""}>
              <span>{brand.name}{brand.isYou ? " (you)" : ""}</span>
              <Bar value={brand.mentionRate} />
              <strong>{pct(brand.mentionRate)}</strong>
            </li>
          ))}
        </ul>
      </section>

      <details className="card more-detail">
        <summary><span>See every answer and the websites AI used</span><Icon name="chevronDown" size={16} /></summary>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Website</th><th>Used in answers</th></tr></thead>
            <tbody>{summary.topDomains.map((row) => <tr key={row.domain}><td className={row.isYou ? "table-primary" : ""}>{row.domain}{row.isYou ? " (you)" : ""}</td><td>{row.citations}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="answer-list">
          {result.answers.map((answer, index) => (
            <details key={index} className="answer">
              <summary>
                <span className="answer-question">{answer.question}</span>
                <span className="answer-tags">
                  <span className="muted">{ENGINE_NAMES[answer.engine]}</span>
                  {answer.error ? <StatusPill label="No answer" tone="neutral" /> : answer.youMentioned ? <StatusPill label="Mentioned you" tone="accent" /> : <StatusPill label="Didn't mention you" tone="neutral" />}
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
      </details>
    </>
  );
}

function askLine(engines: Record<Engine, boolean>): string {
  if (engines.claude && engines.grok) return "Asks: Claude and Grok";
  if (engines.grok) return "Asks: Grok (add an Anthropic key to also ask Claude)";
  if (engines.claude) return "Asks: Claude (add an xAI key to also ask Grok)";
  return "Asks Grok or Claude, once your AI key is added.";
}
