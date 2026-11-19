"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";

type Analysis = {
  domain: string;
  companyName: string;
  summary: string;
  facts: { label: string; value: string; confidence: number }[];
  segments: { name: string; fit: number; companies: string; reason: string }[];
  message: { subject: string; body: string };
  adapter: string;
};

const scanSteps = [
  "Reading the offer and customer proof",
  "Mapping adjacent markets and competitors",
  "Scoring buyer segments against the offer",
  "Rendering a first experiment",
];

export function OnboardingFlow() {
  const [url, setUrl] = useState("merismos.ai");
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [selectedSegment, setSelectedSegment] = useState(0);
  const [approved, setApproved] = useState(false);
  const reduceMotion = useReducedMotion();
  const router = useRouter();

  useEffect(() => {
    if (!loading) return;
    const timer = window.setInterval(() => {
      setScanStep((current) => Math.min(current + 1, scanSteps.length - 1));
    }, 650);
    return () => window.clearInterval(timer);
  }, [loading]);

  async function analyze(event: FormEvent) {
    event.preventDefault();
    setError("");
    setAnalysis(null);
    setScanStep(0);
    setLoading(true);

    const [response] = await Promise.all([
      fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      }),
      new Promise((resolve) => window.setTimeout(resolve, 2600)),
    ]);

    const data = (await response.json()) as Analysis | { error: string };
    setLoading(false);
    if (!response.ok || "error" in data) {
      setError("error" in data ? data.error : "The website could not be analyzed.");
      return;
    }
    setAnalysis(data);
  }

  function approve() {
    setApproved(true);
    window.setTimeout(() => router.push("/knowledge"), 1200);
  }

  return (
    <div className="onboarding-page">
      <header className="onboarding-head">
        <div>
          <p className="eyebrow">New growth workspace</p>
          <h1>Give Merismos one place to begin.</h1>
          <p>Your website is a compact brief. We’ll turn it into a market map, evidence record, and a first experiment for you to correct—not blindly accept.</p>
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
                <input id="workspace-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="yourcompany.com" autoComplete="url" />
                <button className="button button-primary" type="submit">Build the preview <Icon name="arrowRight" size={16} /></button>
              </div>
              {error ? <p className="form-error">{error}</p> : <p className="form-help">This development build uses a local analysis adapter. The production crawler will attach live page-level evidence.</p>}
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
            <h2>{scanSteps[scanStep]}</h2>
            <div className="scan-progress">
              {scanSteps.map((step, index) => <span className={index <= scanStep ? "done" : ""} key={step} />)}
            </div>
            <small>We separate sourced facts from useful hypotheses as we work.</small>
          </motion.section>
        ) : null}

        {analysis ? (
          <motion.section key="result" className="analysis-stage" initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
            <div className="analysis-topline">
              <span><Icon name="checkCircle" size={17} />Preview ready for {analysis.domain}</span>
              <StatusPill label="Development adapter" tone="neutral" />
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
                      <span><small>{fact.label}</small><strong>{fact.value}</strong></span>
                      <em>{fact.confidence}%</em>
                    </motion.div>
                  ))}
                </div>
              </article>

              <article className="analysis-segments card">
                <p className="eyebrow">Where the first experiment could begin</p>
                <h2>Three adjacent markets</h2>
                <div className="segment-picker">
                  {analysis.segments.map((segment, index) => (
                    <button className={selectedSegment === index ? "selected" : ""} onClick={() => setSelectedSegment(index)} key={segment.name}>
                      <span className="fit-badge" style={{ "--fit": `${segment.fit}%` } as React.CSSProperties}><i>{segment.fit}</i><small>fit</small></span>
                      <span><strong>{segment.name}</strong><small>{segment.companies} companies · {segment.reason}</small></span>
                      <Icon name={selectedSegment === index ? "checkCircle" : "chevronRight"} size={17} />
                    </button>
                  ))}
                </div>
              </article>

              <article className="analysis-message card">
                <div className="message-window-head"><small>First-touch preview</small><span><Icon name="lock" size={14} />Not sent</span></div>
                <div className="message-window-body">
                  <p><small>Subject</small>{analysis.message.subject}</p>
                  <pre>{analysis.message.body}</pre>
                  <div className="message-evidence"><Icon name="book" size={14} /><span><strong>3 supported statements</strong><small>1 inferred phrase is marked for review</small></span></div>
                </div>
              </article>
            </div>
            <div className="analysis-actions">
              <button className="button" onClick={() => setAnalysis(null)}>Start over</button>
              <button className="button button-primary" onClick={approve} disabled={approved}>
                {approved ? <><Icon name="check" size={16} />Business twin approved</> : <>Use this as the starting point <Icon name="arrowRight" size={16} /></>}
              </button>
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
