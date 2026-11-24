"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { MAX_EMAILS, unknownPlaceholders } from "@/lib/outreach/checks";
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

  return (
    <div className="step-body">
      <div className="filter-row">
        <label className="field field-grow">
          <span>Anything to focus on <em>(optional)</em></span>
          <input value={focus} maxLength={200} placeholder="e.g. our free 14-day trial" onChange={(event) => setFocus(event.target.value)} />
        </label>
        <button type="button" className="button" onClick={() => void write()} disabled={working}>
          <Icon name="pen" size={15} />{working ? "Writing…" : emails.length ? "Write them again" : "Write my emails"}
        </button>
      </div>
      <p className="muted">{!live ? "Example emails. Sign in to have yours written from your approved facts." : aiReady ? "Takes about 20 seconds and costs about 1 cent. Uses only your approved facts and your customers' own words." : "You'll see example emails until your AI key is added."}</p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {emails.length ? (
        <>
          <ol className="email-list">
            {emails.map((email, index) => {
              const unknown = unknownPlaceholders(`${email.subject} ${email.body}`);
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
