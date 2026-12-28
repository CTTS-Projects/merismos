"use client";

import { ActionButton } from "@/components/action-button";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { Progress, RunMetaLine } from "@/components/research/shared";
import type { BestSellerPlan } from "@/lib/growth/types";
import { runStream } from "@/lib/ndjson";

const SCREENS: Record<string, string> = {
  "Your business": "/knowledge",
  Customers: "/customers",
  Competitors: "/competitors",
  "AI search": "/visibility",
  "Website check": "/tracking",
  Ads: "/ads",
  Content: "/content",
  "Weekly summary": "/reports",
};

/** The plan to become the product buyers pick, written from every piece of evidence. */
export function BestSellerTool({ initial, live }: { initial: BestSellerPlan | null; live: boolean }) {
  const [plan, setPlan] = useState<BestSellerPlan | null>(initial);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setError(null);
    setProgress("Starting");
    try {
      setPlan(await runStream<BestSellerPlan>("/api/best-seller", {}, setProgress));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Writing the plan failed.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <div className="tool-actions">
        <ActionButton className="button button-primary" onClick={() => void run()} busy={progress !== null} busyLabel="Writing the plan…">
          {plan?.mode === "live" ? "Write it again with the latest results" : "Write my plan"} <Icon name="arrowRight" size={16} />
        </ActionButton>
        <span className="muted">{live ? "About a minute. Costs about 3–5 cents." : "You'll see an example until your AI key is added."}</span>
      </div>
      {progress ? <Progress message={progress} /> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {plan ? <Plan plan={plan} /> : null}
    </>
  );
}

function Plan({ plan }: { plan: BestSellerPlan }) {
  return (
    <>
      <RunMetaLine meta={plan} />

      <section className="card promise-card">
        <span className="hero-piece-label">Your promise</span>
        <p className="promise-line">{plan.promise.line}</p>
        <p className="muted">{plan.promise.why}</p>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>This week</h2><p>The three things that will move sales most.</p></div></div>
        <ol className="week-actions">
          {plan.thisWeek.map((item, index) => (
            <li key={item.action}>
              <span className="week-number" aria-hidden="true">{index + 1}</span>
              <div><strong>{item.action}</strong><p>{item.why}</p></div>
              {SCREENS[item.where] ? <Link className="button button-small" href={SCREENS[item.where]}>Open {item.where}</Link> : null}
            </li>
          ))}
        </ol>
      </section>

      <div className="dash-grid halves">
        <section className="card plan-card">
          <h2>Sell to these people first</h2>
          <p className="plan-lead">{plan.bestCustomers.who}</p>
          <p className="muted">{plan.bestCustomers.why}</p>
        </section>
        <section className="card plan-card">
          <h2>Proof to show</h2>
          <ul className="plan-list">{plan.proof.map((item) => <li key={item.what}><strong>{item.what}</strong><span>{item.source}</span></li>)}</ul>
        </section>
        <section className="card plan-card">
          <h2>Make the offer easier to say yes to</h2>
          <p className="plan-note">Ideas to test</p>
          <ul className="plan-list">{plan.offer.map((item) => <li key={item.idea}><strong>{item.idea}</strong><span>{item.why}</span></li>)}</ul>
        </section>
        <section className="card plan-card">
          <h2>Price and packaging</h2>
          <p className="plan-note">Ideas to test</p>
          <ul className="plan-list">{plan.pricing.map((item) => <li key={item.idea}><strong>{item.idea}</strong><span>{item.why}</span></li>)}</ul>
        </section>
      </div>

      <section className="card">
        <div className="card-header"><div><h2>Where to sell</h2><p>Best first, from your results.</p></div></div>
        <ol className="week-actions">
          {plan.channels.map((item, index) => (
            <li key={item.channel}>
              <span className="week-number muted-number" aria-hidden="true">{index + 1}</span>
              <div><strong>{item.channel}</strong><p>{item.why}</p><p className="plan-next">Next: {item.nextStep}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>What buyers worry about, and what to say</h2></div></div>
        <ul className="objection-list">
          {plan.objections.map((item) => <li key={item.objection}><strong>&ldquo;{item.objection}&rdquo;</strong><p>{item.answer}</p></li>)}
        </ul>
      </section>

      <p className="run-meta">Based on: {plan.basedOn.join(", ")}.</p>
    </>
  );
}
