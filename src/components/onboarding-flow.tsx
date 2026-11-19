"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { approveTwin } from "@/app/actions/knowledge";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import type { AnalysisResult, AnalyzeEvent, AnalyzeStage } from "@/lib/analysis/types";

const scanSteps = [
  "Reading your website",
  "Understanding the offer and proof",
  "Mapping markets and scoring segments",
  "Checking every claim against its source",
];

const stageStep: Record<AnalyzeStage, number> = { reading: 0, analysing: 1, checking: 3, saving: 3 };

export function OnboardingFlow({
  defaultUrl,
  live,
  reader,
  canSave,
}: {
  defaultUrl: string;
  live: boolean;
  reader: "firecrawl" | "basic";
  canSave: boolean;
}) {
  const [url, setUrl] = useState(defaultUrl);
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [stageMessage, setStageMessage] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [selectedSegment, setSelectedSegment] = useState(0);
  const [approval, setApproval] = useState<"idle" | "saving" | "done">("idle");
  const [approvalError, setApprovalError] = useState("");
  const analysingSince = useRef<number | null>(null);
  const reduceMotion = useReducedMotion();
  const router = useRouter();

  // One Claude call covers both "understanding" and "mapping", so the second
  // step lights up partway through rather than waiting for a server event.
  useEffect(() => {
    if (!loading) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
      if (analysingSince.current && Date.now() - analysingSince.current > 15000) {
        setScanStep((current) => (current === 1 ? 2 : current));
      }
      if (!live) setScanStep((current) => Math.min(current + 1, scanSteps.length - 1));
    }, live ? 1000 : 650);
    return () => window.clearInterval(timer);
  }, [loading, live]);

  async function analyze(event: FormEvent) {
    event.preventDefault();
    setError("");
    setAnalysis(null);
    setScanStep(0);
    setStageMessage("");
    setElapsed(0);
    setSelectedSegment(0);
    setApproval("idle");
    setApprovalError("");
    analysingSince.current = null;
    setLoading(true);

    try {
      const minimumWait = new Promise((resolve) => window.setTimeout(resolve, live ? 0 : 2600));
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });

      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "The website could not be analysed.");
      }

      let result: AnalysisResult | null = null;
      for await (const item of readEvents(response.body)) {
        if (item.type === "progress") {
          setStageMessage(item.message);
          setScanStep((current) => Math.max(current, stageStep[item.stage]));
          if (item.stage === "analysing" && !analysingSince.current) analysingSince.current = Date.now();
        } else if (item.type === "result") {
          result = item.analysis;
        } else {
          throw new Error(item.message);
        }
      }
      if (!result) throw new Error("The analysis stopped before it finished. Try again.");
      await minimumWait;
      setAnalysis(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The website could not be analysed.");
    } finally {
      setLoading(false);
    }
  }

  async function approve() {
    if (!analysis) return;
    if (!analysis.saved && analysis.mode === "live") {
      setApprovalError(`This preview wasn't saved, so there's nothing to approve yet. ${analysis.saveNote ?? "Connect Supabase and sign in to keep analyses."}`);
      return;
    }
    if (!analysis.saved) {
      setApproval("done");
      window.setTimeout(() => router.push("/knowledge"), 900);
      return;
    }
    setApproval("saving");
    const result = await approveTwin(analysis.saved.twinId);
    if (!result.ok) {
      setApproval("idle");
      setApprovalError(result.error);
      return;
    }
    setApproval("done");
    window.setTimeout(() => router.push("/knowledge"), 700);
  }

  const segment = analysis?.segments[selectedSegment];
  const verifiedClaims = analysis?.claims.filter((claim) => claim.verified).length ?? 0;

  return (
    <div className="onboarding-page">
      <header className="onboarding-head">
        <div>
          <p className="eyebrow">New growth workspace</p>
          <h1>Give Merismos one place to begin.</h1>
          <p>Your website is a compact brief. We&rsquo;ll turn it into a market map, evidence record, and a first experiment for you to correct, not blindly accept.</p>
        </div>
        <div className="onboarding-trust">
          <span><Icon name="lock" size={14} />Nothing sends without approval</span>
          <span><Icon name="shield" size={14} />Every claim keeps its source</span>
        </div>
      </header>

      <AnimatePresence mode="wait">
        {!analysis && !loading ? (
          <motion.section
            key="form"
            className="url-stage"
            initial={reduceMotion ? false : { opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <form onSubmit={analyze}>
              <label htmlFor="workspace-url">Company website</label>
              <div className="url-input-wrap">
                <Icon name="globe" size={19} />
                <input id="workspace-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="yourcompany.com" autoComplete="url" required />
                <button className="button button-primary" type="submit">Build the preview <Icon name="arrowRight" size={16} /></button>
              </div>
              {error ? (
                <p className="form-error" role="alert">{error}</p>
              ) : (
                <p className="form-help">
                  {live
                    ? `Live analysis: Merismos reads up to 7 pages${reader === "firecrawl" ? " with Firecrawl" : " (built-in reader; add Firecrawl for JavaScript-heavy sites)"}, then Claude drafts the twin. Takes about a minute.`
                    : "Sample mode: add a Claude API key to .env.local to analyse real websites."}
                </p>
              )}
            </form>
            <div className="onboarding-process">
              <div><span>1</span><strong>Read</strong><small>Offer, proof, positioning</small></div>
              <i />
              <div><span>2</span><strong>Map</strong><small>Markets, buyers, exclusions</small></div>
              <i />
              <div><span>3</span><strong>Propose</strong><small>A measurable first move</small></div>
            </div>
          </motion.section>
        ) : null}

        {loading ? (
          <motion.section key="loading" className="scan-stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="scan-visual" aria-hidden="true">
              <span className="scan-corners" />
              <span className="scan-core"><Icon name="scan" size={26} /></span>
              {scanSteps.map((step, index) => <b key={step} className={index <= scanStep ? "found" : ""} />)}
              {reduceMotion ? null : <motion.i className="scan-line" initial={{ top: "8%" }} animate={{ top: ["8%", "92%", "8%"] }} transition={{ duration: 2.4, ease: "easeInOut", repeat: Infinity }} />}
            </div>
            <p className="eyebrow">Building the business twin</p>
            <h2 aria-live="polite">{scanSteps[scanStep]}</h2>
            <div className="scan-progress">
              {scanSteps.map((step, index) => <span className={index <= scanStep ? "done" : ""} key={step} />)}
            </div>
            <small>
              {live ? `${stageMessage || "Starting"} · ${elapsed}s` : "We separate sourced facts from useful hypotheses as we work."}
            </small>
          </motion.section>
        ) : null}

        {analysis ? (
          <motion.section key="result" className="analysis-stage" initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
            <div className="analysis-topline">
              <span><Icon name="checkCircle" size={17} />Preview ready for {analysis.domain}</span>
              {analysis.mode === "live" ? (
                <StatusPill label={`Live · ${analysis.pages.length} page${analysis.pages.length === 1 ? "" : "s"} read`} tone="accent" />
              ) : (
                <StatusPill label="Sample output" tone="neutral" />
              )}
            </div>
            <div className="analysis-grid">
              <article className="analysis-summary card">
                <div className="analysis-company-mark">{analysis.companyName.charAt(0)}</div>
                <p className="eyebrow">What we understood</p>
                <h2>{analysis.companyName}</h2>
                <p>{analysis.summary}</p>
                <div className="fact-list">
                  {analysis.facts.map((fact, index) => (
                    <motion.div key={fact.label} initial={reduceMotion ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.12 * index }}>
                      <span><small>{fact.label}{fact.basis === "inference" ? " · inferred" : ""}</small><strong>{fact.value}</strong></span>
                      <em>{fact.confidence}%</em>
                    </motion.div>
                  ))}
                </div>
              </article>

              <article className="analysis-segments card">
                <p className="eyebrow">Where the first experiment could begin</p>
                <h2>Three adjacent markets</h2>
                <div className="segment-picker">
                  {analysis.segments.map((item, index) => (
                    <button className={selectedSegment === index ? "selected" : ""} onClick={() => setSelectedSegment(index)} key={item.name}>
                      <span className="fit-badge" style={{ "--fit": `${item.fit}%` } as React.CSSProperties}><i>{item.fit}</i><small>fit</small></span>
                      <span><strong>{item.name}</strong><small>{item.companies ? `${item.companies} companies · ` : ""}{item.reason}</small></span>
                      <Icon name={selectedSegment === index ? "checkCircle" : "chevronRight"} size={17} />
                    </button>
                  ))}
                </div>
                {segment && segment.whyItFits.length > 0 ? (
                  <div className="segment-detail">
                    <div><small>Why it fits</small><ul>{segment.whyItFits.map((line) => <li key={line}>{line}</li>)}</ul></div>
                    {segment.risks.length > 0 ? <div><small>What could weaken it</small><ul>{segment.risks.map((line) => <li key={line}>{line}</li>)}</ul></div> : null}
                    {segment.angle ? <div><small>Angle to test</small><p>{segment.angle}</p></div> : null}
                  </div>
                ) : null}
              </article>

              <article className="analysis-message card">
                <div className="message-window-head"><small>First-touch preview</small><span><Icon name="lock" size={14} />Not sent</span></div>
                <div className="message-window-body">
                  <p><small>Subject</small>{analysis.message.subject}</p>
                  <pre>{analysis.message.body}</pre>
                  <div className="message-evidence">
                    <Icon name="book" size={14} />
                    <span>
                      <strong>{analysis.message.supported} supported statement{analysis.message.supported === 1 ? "" : "s"}</strong>
                      <small>{analysis.message.inferred === 0 ? "Nothing inferred" : `${analysis.message.inferred} inferred phrase${analysis.message.inferred === 1 ? "" : "s"} marked for review`}</small>
                    </span>
                  </div>
                </div>
              </article>
            </div>

            {analysis.claims.length > 0 ? (
              <section className="card evidence-found">
                <div className="card-header">
                  <div>
                    <h2>Evidence found</h2>
                    <p>{verifiedClaims} of {analysis.claims.length} claims were found word for word on your site. Only those can be approved as facts.</p>
                  </div>
                </div>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead><tr><th>Claim</th><th>Source</th><th>Check</th></tr></thead>
                    <tbody>
                      {analysis.claims.map((claim) => (
                        <tr key={claim.statement}>
                          <td><div className="claim-cell"><strong>{claim.statement}</strong><small>&ldquo;{claim.quote}&rdquo;</small></div></td>
                          <td className="muted">{claim.sourceUrl ? <a className="source-link" href={claim.sourceUrl} target="_blank" rel="noreferrer">{pathOf(claim.sourceUrl)}<Icon name="external" size={12} /></a> : "No page cited"}</td>
                          <td>{claim.verified ? <StatusPill label="Quote found" tone="accent" /> : <StatusPill label="Not found" tone="strong" />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : null}

            {analysis.mode === "live" ? (
              <p className="analysis-meta">
                {analysis.reader === "firecrawl" ? "Read with Firecrawl" : "Read with the built-in reader"}
                {analysis.readerNote ? ` (${analysis.readerNote})` : ""}
                {analysis.usage ? ` · ${(analysis.usage.inputTokens + analysis.usage.outputTokens).toLocaleString()} tokens · about $${analysis.usage.costUsd.toFixed(2)}` : ""}
                {analysis.saved ? " · Saved as a draft" : analysis.saveNote ? ` · ${analysis.saveNote}` : !canSave ? " · Not saved" : ""}
              </p>
            ) : null}

            {approvalError ? <p className="form-error" role="alert">{approvalError}</p> : null}
            <div className="analysis-actions">
              <button className="button" onClick={() => setAnalysis(null)}>Start over</button>
              <button className="button button-primary" onClick={approve} disabled={approval !== "idle"}>
                {approval === "done" ? <><Icon name="check" size={16} />Business twin approved</> : approval === "saving" ? "Approving…" : <>Use this as the starting point <Icon name="arrowRight" size={16} /></>}
              </button>
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** Parses a newline-delimited JSON stream into events. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<AnalyzeEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) yield JSON.parse(line) as AnalyzeEvent;
      newline = buffer.indexOf("\n");
    }
    if (done) break;
  }
  if (buffer.trim()) yield JSON.parse(buffer) as AnalyzeEvent;
}

function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname === "/" ? parsed.hostname.replace(/^www\./, "") : parsed.pathname;
  } catch {
    return url;
  }
}
