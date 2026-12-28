"use client";

import { ActionButton } from "@/components/action-button";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { hasVersionB, MAX_EMAILS, unknownPlaceholders } from "@/lib/outreach/checks";
import { sampleEmails } from "@/lib/outreach/samples";
import type { EmailFacts, OutreachEmail, WrittenEmails } from "@/lib/outreach/types";

/** Step 2: what to say. Three short emails written from approved facts, each editable. */

const WAITS = [2, 3, 4, 5, 7, 10, 14];

export function EmailsStep({ live, aiReady, emails, facts, signOff, audience, onChange, onWritten }: { live: boolean; aiReady: boolean; emails: OutreachEmail[]; facts: EmailFacts; signOff: string; audience: string; onChange: (emails: OutreachEmail[]) => void; onWritten: (written: WrittenEmails) => void }) {
  const [focus, setFocus] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function write() {
    setError(null);
    if (!live) {
      onWritten(sampleEmails());
      return;
    }
    setWorking(true);
    try {
      const response = await fetch("/api/outreach/emails", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ focus, audience }) });
      const data = (await response.json()) as WrittenEmails & { error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? "Writing the emails failed.");
      onWritten(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Writing the emails failed.");
    } finally {
      setWorking(false);
    }
  }

  const update = (index: number, change: Partial<OutreachEmail>) => onChange(emails.map((email, at) => (at === index ? { ...email, ...change } : email)));
  const [writingB, setWritingB] = useState(false);
  const [errorB, setErrorB] = useState<string | null>(null);

  async function writeB() {
    const first = emails[0];
    if (!first) return;
    setErrorB(null);
    setWritingB(true);
    try {
      const response = await fetch("/api/outreach/version-b", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject: first.subject, body: first.body, audience }) });
      const data = (await response.json()) as { subject?: string; body?: string; facts?: EmailFacts; error?: string };
      if (!response.ok || !data.subject || !data.body) throw new Error(data.error ?? "Writing version B failed.");
      update(0, { versionB: { subject: data.subject, body: data.body } });
      if (data.facts?.unapproved.length) setErrorB(`Version B uses something you haven't approved: ${data.facts.unapproved.join("; ")}. Change it or approve it in Your business.`);
    } catch (caught) {
      setErrorB(caught instanceof Error ? caught.message : "Writing version B failed.");
    } finally {
      setWritingB(false);
    }
  }

  return (
    <div className="step-body">
      <div className="filter-row">
        <label className="field field-grow">
          <span>Anything to focus on <em>(optional)</em></span>
          <input value={focus} maxLength={200} placeholder="e.g. our free 14-day trial" onChange={(event) => setFocus(event.target.value)} />
        </label>
        <ActionButton className="button" onClick={() => void write()} busy={working} busyLabel="Writing emails…" disabled={writingB}>
          <Icon name="pen" size={15} />{emails.length ? "Write them again" : "Write my emails"}
        </ActionButton>
      </div>
      <p className="muted">{!live ? "Example emails. Sign in to have yours written from your approved facts." : aiReady ? "Takes about 20 seconds and costs about 1 cent. Uses only your approved facts and your customers' own words." : "You'll see example emails until your AI key is added."}</p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {emails.length ? (
        <>
          <ol className="email-list">
            {emails.map((email, index) => {
              const unknown = unknownPlaceholders(`${email.subject} ${email.body} ${email.versionB?.subject ?? ""} ${email.versionB?.body ?? ""}`);
              return (
                <li key={index} className="email-editor">
                  <div className="email-editor-head">
                    <strong>{index === 0 ? "First email" : `Follow-up ${index}`}</strong>
                    {index > 0 ? (
                      <label className="inline-select">
                        <span>sent</span>
                        <select value={email.waitDays} onChange={(event) => update(index, { waitDays: Number(event.target.value) })} aria-label={`Days before follow-up ${index}`}>
                          {WAITS.map((days) => <option key={days} value={days}>{days} days</option>)}
                        </select>
                        <span>after the one before</span>
                      </label>
                    ) : null}
                    {index > 0 ? <button type="button" className="text-button" onClick={() => onChange(emails.filter((_, at) => at !== index))}>Remove</button> : null}
                  </div>
                  <label className="field">
                    <span>Subject</span>
                    <input value={email.subject} maxLength={200} placeholder={index === 0 ? "A few plain words" : "Leave empty to send as a reply in the same thread"} onChange={(event) => update(index, { subject: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Email</span>
                    <textarea rows={index === 0 ? 9 : 6} value={email.body} maxLength={5000} onChange={(event) => update(index, { body: event.target.value })} />
                  </label>
                  {unknown.length ? <p className="draft-warning"><Icon name="alert" size={14} />{unknown.join(", ")} won&rsquo;t be filled in. Use {"{{firstName}}"}, {"{{lastName}}"} or {"{{companyName}}"}.</p> : null}
                  {index === 0 ? (
                    email.versionB ? (
                      <div className="version-b">
                        <div className="email-editor-head">
                          <strong>Version B</strong>
                          <span className="muted">Instantly sends both, then more of whichever gets more replies.</span>
                          <button type="button" className="text-button" onClick={() => update(0, { versionB: null })}>Remove</button>
                        </div>
                        <label className="field">
                          <span>Subject</span>
                          <input value={email.versionB.subject} maxLength={200} onChange={(event) => update(0, { versionB: { subject: event.target.value, body: email.versionB?.body ?? "" } })} />
                        </label>
                        <label className="field">
                          <span>Email</span>
                          <textarea rows={8} value={email.versionB.body} maxLength={5000} onChange={(event) => update(0, { versionB: { subject: email.versionB?.subject ?? "", body: event.target.value } })} />
                        </label>
                        {!hasVersionB(email) ? <p className="draft-warning"><Icon name="alert" size={14} />Version B needs a subject and an email, or remove it.</p> : null}
                      </div>
                    ) : (
                      <div className="version-b-actions">
                        <button type="button" className="button button-small" onClick={() => (live ? void writeB() : update(0, { versionB: { subject: "invoices paid on time", body: "Hi {{firstName}},\n\nMost agency owners I speak to spend Friday afternoons chasing unpaid invoices. Does that ring true at {{companyName}}?\n\nWorth a short reply?" } }))} disabled={writingB || !email.subject.trim() || !email.body.trim()}>
                          <Icon name="split" size={14} />{writingB ? "Writing version B…" : "Test a version B"}
                        </button>
                        <span className="muted">A second first email with a different subject and opening. Instantly splits people between them.</span>
                      </div>
                    )
                  ) : null}
                  {index === 0 && errorB ? <p className="form-error" role="alert">{errorB}</p> : null}
                  <pre className="sign-off" aria-label="Added under every email">{signOff}</pre>
                </li>
              );
            })}
          </ol>
          {emails.length < MAX_EMAILS ? (
            <button type="button" className="button button-small" onClick={() => onChange([...emails, { subject: "", body: "", waitDays: 3 }])}><Icon name="plus" size={14} />Add a follow-up</button>
          ) : null}
          <p className="muted">{"{{firstName}}"} and {"{{companyName}}"} are filled in for each person. Follow-ups stop as soon as someone replies.</p>
          {facts.unapproved.length ? (
            <p className="draft-warning"><Icon name="alert" size={14} />Uses something you haven&rsquo;t approved: {facts.unapproved.join("; ")}. Approve it in Your business or change the email.</p>
          ) : facts.claimsUsed.length ? (
            <p className="draft-facts"><Icon name="check" size={14} />Only states approved facts: {facts.claimsUsed.join("; ")}</p>
          ) : null}
        </>
      ) : (
        <button type="button" className="text-button" onClick={() => onChange([{ subject: "", body: "Hi {{firstName}},\n\n", waitDays: 0 }])}>Or write them yourself</button>
      )}
    </div>
  );
}
