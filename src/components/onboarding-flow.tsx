"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { approveTwin } from "@/app/actions/knowledge";
import { BusinessQuestions } from "@/components/business-questions";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import { emptyAnswers, isAnswersSource, type BusinessAnswers } from "@/lib/analysis/answers";
import type { AnalysisResult, AnalyzeEvent, AnalyzeStage } from "@/lib/analysis/types";

const scanSteps = {
  website: ["Reading your website", "Working out what you sell", "Finding your best customers", "Double-checking every fact"],
  questions: ["Reading your answers", "Working out what you sell", "Finding your best customers", "Double-checking every fact"],
};

const stageStep: Record<AnalyzeStage, number> = { reading: 0, analysing: 1, checking: 3, saving: 3 };

/** Unfinished answers are kept in this browser only, so a refresh doesn't lose them. */
const DRAFT_KEY = "merismos:business-answers";

type Source = "website" | "questions";

export function OnboardingFlow({
  defaultUrl,
  defaultAnswers,
  startWith,
  live,
  reader,
  canSave,
}: {
  defaultUrl: string;
  defaultAnswers: BusinessAnswers | null;
  startWith: Source;
  live: boolean;
  reader: "firecrawl" | "basic";
  canSave: boolean;
}) {
  const [source, setSource] = useState<Source>(startWith);
  const [url, setUrl] = useState(defaultUrl);
  const [answers, setAnswers] = useState<BusinessAnswers>(() => ({ ...emptyAnswers(), ...defaultAnswers }));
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
  const steps = scanSteps[source];

  // Bring back answers typed earlier in this browser, unless saved ones were passed in.
  useEffect(() => {
    if (defaultAnswers) return;
    try {
      const saved = window.localStorage.getItem(DRAFT_KEY);
      if (saved) setAnswers((current) => ({ ...current, ...(JSON.parse(saved) as Partial<BusinessAnswers>) }));
    } catch {
      // Storage can be blocked; the questions still work.
    }
  }, [defaultAnswers]);

  function changeAnswers(next: BusinessAnswers) {
    setAnswers(next);
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
    } catch {
      // Not kept between visits, which is fine.
    }
  }

  function switchTo(next: Source) {
    setError("");
    setSource(next);
  }

  // One AI call covers both "understanding" and "mapping", so the second
  // step lights up partway through rather than waiting for a server event.
  useEffect(() => {
    if (!loading) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
      if (analysingSince.current && Date.now() - analysingSince.current > 15000) {
        setScanStep((current) => (current === 1 ? 2 : current));
      }
      if (!live) setScanStep((current) => Math.min(current + 1, steps.length - 1));
    }, live ? 1000 : 650);
    return () => window.clearInterval(timer);
  }, [loading, live, steps.length]);

  async function run(body: { url: string } | { answers: BusinessAnswers }) {
    setError("");
    setAnalysis(null);
    setScanStep(0);
    setStageMessage("");
    setElapsed(0);
    setApproval("idle");
    setApprovalError("");
    analysingSince.current = null;
    setLoading(true);
    const fallback = "url" in body ? "The website could not be analysed." : "Your answers could not be read.";

    try {
      const minimumWait = new Promise((resolve) => window.setTimeout(resolve, live ? 0 : 2600));
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? fallback);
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
      setError(caught instanceof Error ? caught.message : fallback);
    } finally {
      setLoading(false);
    }
  }

  function analyzeWebsite(event: FormEvent) {
    event.preventDefault();
    void run({ url });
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
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      // Nothing to clear.
    }
    setApproval("done");
    window.setTimeout(() => router.push("/knowledge"), 700);
  }

  const fromAnswers = analysis?.source === "answers";
  const verifiedClaims = analysis?.claims.filter((claim) => claim.verified).length ?? 0;

  return (
    <div className="onboarding-page">
      <header className="onboarding-head">
        <div>
          <h1>{source === "questions" ? "Tell us about your business" : "Start with your website"}</h1>
          <p>
            {source === "questions"
              ? "No website needed. Answer a few short questions and we’ll write a short profile for you to check."
              : "Type your address. We read the site and write a short profile for you to check."}
          </p>
        </div>
      </header>

      <AnimatePresence mode="wait">
        {!analysis && !loading && source === "website" ? (
          <motion.section
            key="form"
            className="url-stage"
            initial={reduceMotion ? false : { opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <form onSubmit={analyzeWebsite}>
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
                  {live ? "Takes a minute or two and costs about 5–15 cents." : "Example mode: you'll see a made-up result until your AI key is added."}
                </p>
              )}
            </form>
            <div className="no-website">
              <div>
                <strong>No website yet?</strong>
                <span>Answer a few short questions about what you sell and who buys it instead.</span>
              </div>
              <button className="button" type="button" onClick={() => switchTo("questions")}><Icon name="pen" size={15} />Answer a few questions</button>
            </div>
          </motion.section>
        ) : null}

        {!analysis && !loading && source === "questions" ? (
          <motion.section
            key="questions"
            className="url-stage"
            initial={reduceMotion ? false : { opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <BusinessQuestions
              answers={answers}
              onChange={changeAnswers}
              onSubmit={(final) => void run({ answers: final })}
              onWebsite={() => switchTo("website")}
              error={error}
              live={live}
            />
          </motion.section>
        ) : null}

        {loading ? (
          <motion.section key="loading" className="scan-stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="scan-visual" aria-hidden="true">
              <span className="scan-corners" />
              <span className="scan-core"><Icon name="scan" size={26} /></span>
              {steps.map((step, index) => <b key={step} className={index <= scanStep ? "found" : ""} />)}
              {reduceMotion ? null : <motion.i className="scan-line" initial={{ top: "8%" }} animate={{ top: ["8%", "92%", "8%"] }} transition={{ duration: 2.4, ease: "easeInOut", repeat: Infinity }} />}
            </div>
            <p className="eyebrow">{source === "questions" ? `Reading your answers about ${answers.name.trim() || "your business"}` : `Reading ${url.replace(/^https?:\/\//, "")}`}</p>
            <h2 aria-live="polite">{steps[scanStep]}</h2>
            <div className="scan-progress">
              {steps.map((step, index) => <span className={index <= scanStep ? "done" : ""} key={step} />)}
            </div>
            <small>
              {live ? `${elapsed} seconds · usually done within a minute` : "Making an example result"}
            </small>
          </motion.section>
        ) : null}

        {analysis ? (
          <motion.section key="result" className="analysis-stage" initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
            <div className="analysis-topline">
              <span><Icon name="checkCircle" size={17} />{fromAnswers ? <>Here&rsquo;s what we took from your answers</> : <>Here&rsquo;s what we found on {analysis.domain}</>}</span>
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
                <span>More detail: {verifiedClaims} of {analysis.claims.length} facts {fromAnswers ? "taken word for word from your answers" : "found word for word on your site"}, and a sample first email</span>
                <Icon name="chevronDown" size={16} />
              </summary>
              {analysis.claims.length > 0 ? (
                <ul className="fact-rows">
                  {analysis.claims.map((claim) => (
                    <li key={claim.statement} className="fact-row">
                      <div>
                        <strong>{claim.statement}</strong>
                        <small>
                          {isAnswersSource(claim.sourceUrl)
                            ? "From your answers"
                            : claim.sourceUrl
                              ? <>From <a className="source-link" href={claim.sourceUrl} target="_blank" rel="noreferrer">{pathOf(claim.sourceUrl)}<Icon name="external" size={11} /></a></>
                              : "No page given"}
                        </small>
                        {claim.verified && claim.quote ? <blockquote className="fact-quote">{claim.quote}</blockquote> : null}
                      </div>
                      {claim.verified
                        ? <StatusPill label={fromAnswers ? "In your answers" : "Found on your site"} tone="accent" />
                        : <StatusPill label={fromAnswers ? "Not in your answers" : "Couldn't find it"} tone="strong" />}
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
              <button className="button" onClick={() => setAnalysis(null)}>{fromAnswers ? "Change my answers" : "Start again"}</button>
              <button className="button button-primary" onClick={approve} disabled={approval !== "idle"}>
                {approval === "done" ? <><Icon name="check" size={16} />Saved</> : approval === "saving" ? "Saving…" : <>Looks right, save it <Icon name="arrowRight" size={16} /></>}
              </button>
              {approval === "done" && analysis.saved ? (
                <span className="profile-save-confetti" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
              ) : null}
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
