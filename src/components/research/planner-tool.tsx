"use client";

import { useState } from "react";
import { StatusPill } from "@/components/primitives";
import { minimumDetectableLift, planAbTest, planGeoHoldout } from "@/lib/research/planner";

const number = new Intl.NumberFormat("en-GB");
const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const VERDICT = { ready: { label: "Worth running", tone: "accent" }, slow: { label: "Slow", tone: "neutral" }, "too-small": { label: "Too small", tone: "strong" } } as const;

function NumberField({ label, value, onChange, suffix, step = "any" }: { label: string; value: string; onChange: (value: string) => void; suffix?: string; step?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="input-suffix">
        <input inputMode="decimal" type="number" min="0" step={step} value={value} onChange={(event) => onChange(event.target.value)} />
        {suffix ? <small>{suffix}</small> : null}
      </span>
    </label>
  );
}

export function PlannerTool() {
  const [tab, setTab] = useState<"ab" | "geo">("ab");
  return (
    <>
      <div className="segment-tabs" role="tablist" aria-label="Test type">
        <button type="button" role="tab" aria-selected={tab === "ab"} className={tab === "ab" ? "active" : ""} onClick={() => setTab("ab")}>A/B test</button>
        <button type="button" role="tab" aria-selected={tab === "geo"} className={tab === "geo" ? "active" : ""} onClick={() => setTab("geo")}>Regional holdout</button>
      </div>
      {tab === "ab" ? <AbPlanner /> : <GeoPlanner />}
    </>
  );
}

function AbPlanner() {
  const [baseline, setBaseline] = useState("3");
  const [lift, setLift] = useState("20");
  const [traffic, setTraffic] = useState("500");
  const [variants, setVariants] = useState("2");
  const [cpc, setCpc] = useState("");
  const [confidence, setConfidence] = useState("0.95");

  const plan = planAbTest({
    baselineRate: Number(baseline) / 100,
    relativeLift: Number(lift) / 100,
    dailyTraffic: Number(traffic),
    variants: Number(variants),
    confidence: Number(confidence),
    costPerVisitor: cpc ? Number(cpc) : undefined,
  });
  const mde = minimumDetectableLift(Number(baseline) / 100, Number(traffic), 28, Number(variants), Number(confidence));

  return (
    <div className="planner-grid">
      <section className="card">
        <div className="card-header"><div><h2>Your numbers</h2><p>Landing page, ad or email: anything with visitors and conversions.</p></div></div>
        <div className="tool-body">
          <div className="field-row">
            <NumberField label="Current conversion rate" value={baseline} onChange={setBaseline} suffix="%" />
            <NumberField label="Smallest lift worth finding" value={lift} onChange={setLift} suffix="%" />
          </div>
          <div className="field-row">
            <NumberField label="Visitors per day (all versions)" value={traffic} onChange={setTraffic} step="1" />
            <NumberField label="Versions, including the current one" value={variants} onChange={setVariants} step="1" />
          </div>
          <div className="field-row">
            <NumberField label="Cost per visitor (optional)" value={cpc} onChange={setCpc} suffix="$" />
            <label className="field">
              <span>Confidence</span>
              <select value={confidence} onChange={(event) => setConfidence(event.target.value)}>
                <option value="0.9">90%</option>
                <option value="0.95">95% (standard)</option>
                <option value="0.99">99%</option>
              </select>
            </label>
          </div>
        </div>
      </section>
      <section className="card planner-output">
        <div className="card-header"><div><h2>What the test needs</h2></div><StatusPill label={VERDICT[plan.verdict].label} tone={VERDICT[plan.verdict].tone} /></div>
        <div className="tool-body">
          <dl className="planner-stats">
            <div><dt>Visitors per version</dt><dd>{Number.isFinite(plan.perVariant) ? number.format(plan.perVariant) : "–"}</dd></div>
            <div><dt>Total visitors</dt><dd>{Number.isFinite(plan.total) ? number.format(plan.total) : "–"}</dd></div>
            <div><dt>Days to run</dt><dd>{plan.days ?? "–"}</dd></div>
            <div><dt>Traffic cost</dt><dd>{plan.cost !== null ? money.format(plan.cost) : "–"}</dd></div>
          </dl>
          <p className="planner-message">{plan.message}</p>
          <p className="muted">
            With this traffic, a 4-week test can detect a lift of {mde !== null ? `${Math.round(mde * 100)}% or more` : "nothing useful"} (from {baseline}% to {mde !== null ? ((Number(baseline) * (1 + mde))).toFixed(2) : "–"}%). Fix the sample size before you start and don&rsquo;t stop early.
          </p>
        </div>
      </section>
    </div>
  );
}

function GeoPlanner() {
  const [weekly, setWeekly] = useState("120");
  const [share, setShare] = useState("20");
  const [weeks, setWeeks] = useState("4");
  const [variation, setVariation] = useState("15");
  const plan = planGeoHoldout({ weeklyConversions: Number(weekly), holdoutShare: Number(share) / 100, weeks: Number(weeks), weeklyVariation: Number(variation) / 100 });

  return (
    <div className="planner-grid">
      <section className="card">
        <div className="card-header"><div><h2>Your numbers</h2><p>Switch ads off in some regions and compare. This is how you find out how many sales ads really add.</p></div></div>
        <div className="tool-body">
          <div className="field-row">
            <NumberField label="Conversions per week, all regions" value={weekly} onChange={setWeekly} step="1" />
            <NumberField label="Share of conversions in held-out regions" value={share} onChange={setShare} suffix="%" />
          </div>
          <div className="field-row">
            <NumberField label="Weeks the test runs" value={weeks} onChange={setWeeks} step="1" />
            <NumberField label="Normal week-to-week swing" value={variation} onChange={setVariation} suffix="%" />
          </div>
        </div>
      </section>
      <section className="card planner-output">
        <div className="card-header"><div><h2>What it can detect</h2></div><StatusPill label={VERDICT[plan.verdict].label} tone={VERDICT[plan.verdict].tone} /></div>
        <div className="tool-body">
          <dl className="planner-stats">
            <div><dt>Smallest effect it can see</dt><dd>{Number.isFinite(plan.detectableLift) ? `${Math.round(plan.detectableLift * 100)}%` : "–"}</dd></div>
            <div><dt>Held-out conversions per week</dt><dd>{number.format(Math.round(plan.holdoutConversions))}</dd></div>
          </dl>
          <p className="planner-message">{plan.message}</p>
          <p className="muted">A rough first check. Real regional tests pick matched regions from history; Merismos will do that once your ad accounts are connected.</p>
        </div>
      </section>
    </div>
  );
}
