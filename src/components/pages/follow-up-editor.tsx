"use client";

import { useState, useTransition } from "react";
import { saveFlow, sendTestFollowUp, setFlowStatus, type FollowUpResult } from "@/app/actions/follow-ups";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import type { FlowStatus, FlowStep, FlowVerdict, GroupStats } from "@/lib/follow-ups/rules";

type Draft = { day: string; subject: string; body: string };

const STATUS = { on: { label: "On", tone: "accent" }, off: { label: "Off", tone: "neutral" }, draft: { label: "Not on yet", tone: "neutral" } } as const;
const rate = (group: GroupStats) => (group.people ? `${((group.customers / group.people) * 100).toFixed(1)}%` : "–");

export function FollowUpEditor({
  status,
  saved,
  steps: initialSteps,
  fromName: initialFrom,
  replyTo: initialReply,
  postalAddress: initialAddress,
  stats,
  waiting,
  verdict,
  ai,
  emailReady,
  ready,
}: {
  status: FlowStatus;
  saved: boolean;
  steps: FlowStep[];
  fromName: string;
  replyTo: string;
  postalAddress: string;
  stats: { emails: GroupStats; holdout: GroupStats };
  waiting: number;
  verdict: FlowVerdict;
  ai: boolean;
  emailReady: boolean;
  ready: boolean;
}) {
  const [steps, setSteps] = useState<Draft[]>(initialSteps.map((step) => ({ day: String(step.day), subject: step.subject, body: step.body })));
  const [fromName, setFromName] = useState(initialFrom);
  const [replyTo, setReplyTo] = useState(initialReply);
  const [postalAddress, setPostalAddress] = useState(initialAddress);
  const [dirty, setDirty] = useState(!saved);
  const [result, setResult] = useState<FollowUpResult | null>(null);
  const [writing, setWriting] = useState(false);
  const [pending, start] = useTransition();

  function run(action: () => Promise<FollowUpResult>, clean = false) {
    setResult(null);
    start(async () => {
      const outcome = await action();
      setResult(outcome);
      if (outcome.ok && clean) setDirty(false);
    });
  }

  function change(index: number, patch: Partial<Draft>) {
    setSteps((current) => current.map((step, at) => (at === index ? { ...step, ...patch } : step)));
    setDirty(true);
  }

  async function write() {
    setResult(null);
    setWriting(true);
    try {
      const response = await fetch("/api/follow-ups/write", { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as { steps?: FlowStep[]; error?: string };
      if (!response.ok || !data.steps) throw new Error(data.error ?? "Writing the emails failed. Try again.");
      setSteps(data.steps.map((step) => ({ day: String(step.day), subject: step.subject, body: step.body })));
      setDirty(true);
      setResult({ ok: true, message: "Written. Read them, change anything, then save." });
    } catch (caught) {
      setResult({ ok: false, error: caught instanceof Error ? caught.message : "Writing the emails failed." });
    } finally {
      setWriting(false);
    }
  }

  const pill = STATUS[status];
  const on = status === "on";
  return (
    <>
      <header className="page-header pages-head">
        <div>
          <h1>Follow-up emails</h1>
          <p className="page-description">Send follow-ups to people who opt in on your landing pages. One in ten who opt in gets no emails so you can compare results.</p>
        </div>
        <div className="pages-head-actions">
          <StatusPill label={pill.label} tone={pill.tone} />
          {on ? (
            <button className="button" type="button" disabled={pending} onClick={() => run(() => setFlowStatus("off"))}><Icon name="pause" size={16} />Turn off</button>
          ) : (
            <button className="button button-primary" type="button" disabled={pending || dirty || !ready} title={dirty ? "Save the emails first" : undefined} onClick={() => run(() => setFlowStatus("on"))}><Icon name="play" size={16} />Turn on</button>
          )}
        </div>
      </header>
      {result ? <p className={result.ok ? "form-success" : "form-error"} role={result.ok ? "status" : "alert"}>{result.ok ? result.message : result.error}</p> : null}
      {!ready ? <p className="form-error" role="alert">The database needs updating first. Migrations run on the next production deploy.</p> : null}
      {!emailReady ? <p className="muted pages-hint">Email isn&rsquo;t set up on the server yet (RESEND_API_KEY and EMAIL_FROM), so these can&rsquo;t be turned on.</p> : null}

      <section className="card">
        <div className="card-header"><div><h2>Do the emails work?</h2><p>{verdict.message}</p></div></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Group</th><th>Leads</th><th>Became customers</th><th>Rate</th></tr></thead>
            <tbody>
              <tr><td className="table-primary">Got the emails</td><td>{stats.emails.people}</td><td>{stats.emails.customers}</td><td>{rate(stats.emails)}</td></tr>
              <tr><td className="table-primary">Got no emails (1 in 10)</td><td>{stats.holdout.people}</td><td>{stats.holdout.customers}</td><td>{rate(stats.holdout)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="muted pages-note">A lead counts as a customer when you press <strong>Became a customer</strong> on it, or when your website reports a sale with their email. {waiting ? `${waiting} lead${waiting === 1 ? " is" : "s are"} waiting for their next email.` : ""} Emails go out once a day, mid-afternoon (UTC).</p>
      </section>

      <section className="card">
        <div className="card-header">
          <div><h2>The emails</h2><p>Use <code>{"{name}"}</code> for the person&rsquo;s first name. Every live email includes your business details and an unsubscribe link.</p></div>
          <div className="version-actions">
            <button className="button button-small" type="button" disabled={writing || pending || !ai} title={ai ? undefined : "Add your AI key first"} onClick={() => void write()}>{writing ? "Writing…" : "Write them for me"}</button>
          </div>
        </div>
        <div className="tool-body">
          <div className="field-row">
            <label className="field"><span>From name</span><input value={fromName} maxLength={80} onChange={(event) => { setFromName(event.target.value); setDirty(true); }} /></label>
            <label className="field"><span>Replies go to</span><input type="email" value={replyTo} maxLength={254} onChange={(event) => { setReplyTo(event.target.value); setDirty(true); }} /></label>
          </div>
          <label className="field"><span>Business mailing address</span><textarea rows={2} value={postalAddress} maxLength={500} onChange={(event) => { setPostalAddress(event.target.value); setDirty(true); }} /></label>
        </div>
        {steps.map((step, index) => (
          <div key={index} className="follow-step">
            <div className="follow-step-head">
              <strong>Email {index + 1}</strong>
              <label className="follow-day">Day <input type="number" min={0} max={60} value={step.day} onChange={(event) => change(index, { day: event.target.value })} /> after they arrive</label>
              <span className="version-actions">
                <button className="button button-small" type="button" disabled={pending || dirty} title={dirty ? "Save first" : undefined} onClick={() => run(() => sendTestFollowUp(index))}><Icon name="send" size={14} />Send me a test</button>
                {steps.length > 1 ? <button className="button button-small" type="button" onClick={() => { setSteps(steps.filter((_, at) => at !== index)); setDirty(true); }}>Remove</button> : null}
              </span>
            </div>
            <label className="field"><span>Subject</span><input value={step.subject} maxLength={120} onChange={(event) => change(index, { subject: event.target.value })} /></label>
            <label className="field"><span>Email</span><textarea rows={7} value={step.body} maxLength={3000} onChange={(event) => change(index, { body: event.target.value })} /></label>
          </div>
        ))}
        {steps.length < 5 ? (
          <div className="tool-body">
            <div><button className="button button-small" type="button" onClick={() => { const last = steps[steps.length - 1]; setSteps([...steps, { day: String(Math.min(60, Number(last?.day ?? 0) + 7)), subject: "", body: "Hi {name},\n\n" }]); setDirty(true); }}><Icon name="plus" size={14} />Add an email</button></div>
          </div>
        ) : null}
      </section>

      <div className={`save-bar${dirty ? " dirty" : ""}`}>
        <span>{dirty ? "You have changes that aren't saved." : "All changes saved."}</span>
        <button className="button button-primary" type="button" disabled={pending || !dirty || !ready} onClick={() => run(() => saveFlow({ steps, fromName, replyTo, postalAddress }), true)}>{pending ? "Saving…" : "Save emails"}</button>
      </div>
    </>
  );
}
