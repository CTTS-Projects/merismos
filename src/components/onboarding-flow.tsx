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
  "Working out what you sell",
  "Finding your best customers",
  "Double-checking every fact",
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
  const [, setStageMessage] = useState("");
  const [elapsed, setElapsed] = useState(0);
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

  const verifiedClaims = analysis?.claims.filter((claim) => claim.verified).length ?? 0;

  return (
    <div className="onboarding-page">
      <header className="onboarding-head">
        <div>
          <p className="eyebrow">Step 1 of 6</p>
          <h1>Start with your website.</h1>
          <p>Type your website address. Merismos reads it and writes a short profile of your business for you to check. Nothing is sent to anyone.</p>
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
              <label htmlFor="workspace-url">Your website</label>
              <div className="url-input-wrap">
                <Icon name="globe" size={19} />
                <input id="workspace-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="yourcompany.com" autoComplete="url" required />
                <button className="button button-primary" type="submit">Read my website <Icon name="arrowRight" size={16} /></button>
              </div>
              {error ? (
                <p className="form-error" role="alert">{error}</p>
              ) : (
                <p className="form-help">
                  {live ? "Takes about a minute and costs around $0.15." : "Example mode: you'll see a made-up result until your Claude key is added."}
                </p>
              )}
            </form>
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
            <p className="eyebrow">Reading {url.replace(/^https?:\/\//, "")}</p>
            <h2 aria-live="polite">{scanSteps[scanStep]}</h2>
            <div className="scan-progress">
              {scanSteps.map((step, index) => <span className={index <= scanStep ? "done" : ""} key={step} />)}
            </div>
            <small>
              {live ? `${elapsed} seconds · usually done within a minute` : "Making an example result"}
            </small>
          </motion.section>
        ) : null}

        {analysis ? (
          <motion.section key="result" className="analysis-stage" initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
            <div className="analysis-topline">
              <span><Icon name="checkCircle" size={17} />Here&rsquo;s what we found on {analysis.domain}</span>
              {analysis.mode === "live" ? null : <StatusPill label="Example" tone="neutral" />}
            </div>
            <div className="analysis-grid two">
              <article className="analysis-summary card">
                <p className="eyebrow">Your business in short</p>
                <h2>{analysis.companyName}</h2>
                <p>{analysis.summary}</p>
                <dl className="profile-facts">
                  {analysis.facts.map((fact) => (
                    <div key={fact.label}>
                      <dt>{factLabel(fact.label)}{fact.basis === "inference" ? " (our guess)" : ""}</dt>
                      <dd>{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              </article>

              <article className="analysis-segments card">
                <p className="eyebrow">Best customers to go after</p>
                <h2>Our top {analysis.segments.length} suggestions</h2>
                <ul className="fact-rows compact">
                  {analysis.segments.map((item) => (
                    <li key={item.name} className="fact-row">
                      <div><strong>{item.name}</strong><small>{item.reason}</small></div>
                      <StatusPill label={item.fit >= 85 ? "Strong fit" : item.fit >= 70 ? "Good fit" : "Worth testing"} tone={item.fit >= 85 ? "accent" : "neutral"} />
                    </li>
                  ))}
                </ul>
              </article>
            </div>

            <details className="more-detail card">
              <summary>
                <span>More detail: {verifiedClaims} of {analysis.claims.length} facts found word for word on your site, and a sample first email</span>
                <Icon name="chevronDown" size={16} />
              </summary>
              {analysis.claims.length > 0 ? (
                <ul className="fact-rows">
                  {analysis.claims.map((claim) => (
                    <li key={claim.statement} className="fact-row">
                      <div>
                        <strong>{claim.statement}</strong>
                        <small>{claim.sourceUrl ? <>From <a className="source-link" href={claim.sourceUrl} target="_blank" rel="noreferrer">{pathOf(claim.sourceUrl)}<Icon name="external" size={11} /></a></> : "No page given"}</small>
                      </div>
                      {claim.verified ? <StatusPill label="Found on your site" tone="accent" /> : <StatusPill label="Couldn't find it" tone="strong" />}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="sample-email">
                <p className="eyebrow">A first email we could write (not sent)</p>
                <p><strong>{analysis.message.subject}</strong></p>
                <pre>{analysis.message.body}</pre>
              </div>
            </details>

            {analysis.mode === "live" ? (
              <p className="analysis-meta">
                Cost about ${analysis.usage ? analysis.usage.costUsd.toFixed(2) : "0.00"}
                {analysis.saved ? " · Saved" : analysis.saveNote ? ` · ${analysis.saveNote}` : !canSave ? " · Not saved" : ""}
              </p>
            ) : null}

            {approvalError ? <p className="form-error" role="alert">{approvalError}</p> : null}
            <div className="analysis-actions">
              <button className="button" onClick={() => setAnalysis(null)}>Start again</button>
              <button className="button button-primary" onClick={approve} disabled={approval !== "idle"}>
                {approval === "done" ? <><Icon name="check" size={16} />Saved</> : approval === "saving" ? "Saving…" : <>Looks right, save it <Icon name="arrowRight" size={16} /></>}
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

function factLabel(label: string): string {
  const map: Record<string, string> = { Offer: "What you sell", "Primary buyer": "Who buys it", "Sales motion": "How you sell", "Best proof": "Your best proof" };
  return map[label] ?? label;
}
