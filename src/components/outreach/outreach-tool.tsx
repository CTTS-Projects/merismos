"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { clearOutreachDraft, saveDoNotEmail, saveOutreachDraft, saveOutreachSettings, startOutreach } from "@/app/actions/outreach";
import { Icon } from "@/components/icon";
import { canStart, cleanPeople, DEFAULT_PER_MAILBOX, footer, MAX_PEOPLE, PER_MAILBOX, startChecks, TIMEZONES, type TimezoneValue } from "@/lib/outreach/checks";
import type { ToolState } from "@/lib/outreach/connection";
import type { Mailbox, OutreachCampaign, OutreachDraft, OutreachSettings, Prospect } from "@/lib/outreach/types";
import { CampaignList } from "./campaigns";
import { ToolCard } from "./connect";
import { EmailsStep } from "./emails";
import { PeopleStep } from "./people";
import { ShowMore } from "@/components/show-more";

/**
 * The Outreach screen: connect Instantly (and Apollo if wanted), pick who to
 * email, write the emails, check everything and start. Nothing is sent until
 * the last "Yes, start sending".
 */

export type OutreachToolProps = {
  live: boolean;
  aiReady: boolean;
  instantly: { state: ToolState; mailboxes: Mailbox[]; error: string | null };
  apollo: { state: ToolState };
  calcom: { state: ToolState };
  /** HubSpot is connected, so customers and unsubscribed people are left out at start. */
  hubspot: boolean;
  settings: OutreachSettings;
  draft: OutreachDraft | null;
  campaigns: OutreachCampaign[];
  company: string;
  ownDomain: string;
  buyer: string;
  statsError: string | null;
};

const EMPTY: OutreachDraft = { id: null, name: "", people: [], emails: [], facts: { claimsUsed: [], unapproved: [] } };

export function OutreachTool(props: OutreachToolProps) {
  const { live, aiReady, instantly, apollo, calcom, campaigns, company } = props;
  const [draft, setDraft] = useState<OutreachDraft>(props.draft ?? EMPTY);
  const [settings, setSettings] = useState(props.settings);
  const readyBoxes = instantly.mailboxes.filter((mailbox) => mailbox.ready);
  const [senders, setSenders] = useState<string[]>(readyBoxes.map((mailbox) => mailbox.email));
  const [perMailbox, setPerMailbox] = useState<number>(DEFAULT_PER_MAILBOX);
  const [timezone, setTimezone] = useState<TimezoneValue>(TIMEZONES[0].value);
  const [confirmed, setConfirmed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [audience, setAudience] = useState("");
  // With campaigns already running, the builder waits behind one button; a half-written draft opens it.
  // One builder step open at a time: the first one not done yet.
  const [openStep, setOpenStep] = useState<1 | 2 | 3>(!props.draft?.people.length ? 1 : !props.draft?.emails.length ? 2 : 3);
  const [building, setBuilding] = useState(props.campaigns.length === 0 || Boolean(props.draft?.people.length || props.draft?.emails.length));

  // Keep what's being prepared, so a reload doesn't lose people (Apollo emails cost credits).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!live) return;
    const timer = setTimeout(() => {
      void saveOutreachDraft(draft).then((saved) => {
        if (saved.ok && saved.data.id !== draft.id) setDraft((current) => ({ ...current, id: saved.data.id }));
      });
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.people, draft.emails, draft.name, live]);

  function addPeople(people: Prospect[]): string {
    const combined = cleanPeople([...draft.people, ...people], { doNotEmail: settings.doNotEmail, ownDomain: props.ownDomain });
    const kept = combined.people.slice(0, MAX_PEOPLE);
    const added = kept.length - draft.people.length;
    setDraft({ ...draft, people: kept });
    const notes = [combined.duplicates ? `${combined.duplicates} already on the list` : "", combined.blocked ? `${combined.blocked} on your do-not-email list` : "", combined.people.length > MAX_PEOPLE ? `the list is capped at ${MAX_PEOPLE}` : ""].filter(Boolean);
    return `Added ${added} to the list.${notes.length ? ` Left out: ${notes.join(", ")}.` : ""}`;
  }

  const signOff = footer(settings, company);
  const checks = [
    ...startChecks({ instantlyConnected: live ? instantly.state === "connected" : true, mailboxes: instantly.mailboxes, senders, people: draft.people.length, emails: draft.emails, settings, unapproved: draft.facts.unapproved, confirmed }),
    ...(props.hubspot ? [{ key: "hubspot", label: "Checked against HubSpot when you start", ok: true, blocking: false, detail: "Customers, people in a deal, and anyone unsubscribed in HubSpot are left out." }] : []),
  ];
  const ready = canStart(checks);
  const dailyLimit = perMailbox * senders.length;
  const days = useMemo(() => (dailyLimit ? Math.ceil(draft.people.length / dailyLimit) : 0), [dailyLimit, draft.people.length]);

  function saveSettingsNow(next: OutreachSettings) {
    setSettings(next);
    if (live) void saveOutreachSettings({ senderName: next.senderName, postalAddress: next.postalAddress, bookingLink: next.bookingLink }).then((saved) => { if (!saved.ok) setResult({ ok: false, text: saved.error }); });
  }

  function start() {
    startTransition(async () => {
      setResult(null);
      if (!live) {
        setResult({ ok: true, text: "Example only: nothing was sent. Sign in and connect Instantly to send for real." });
        setAsking(false);
        return;
      }
      const started = await startOutreach({ draft: { ...draft, name: draft.name.trim() }, senders, perMailbox, timezone, confirmed: true });
      setAsking(false);
      if (started.ok) {
        setResult({ ok: true, text: started.message });
        setDraft(EMPTY);
        setConfirmed(false);
      } else setResult({ ok: false, text: started.error });
    });
  }

  return (
    <>
      <ToolCard tool="instantly" state={instantly.state} live={live} mailboxes={instantly.mailboxes} error={instantly.error} />

      {props.statsError ? <div className="inline-notice strong" role="alert"><Icon name="alert" size={15} /><span><strong>Couldn&rsquo;t get the latest numbers.</strong> {props.statsError}</span></div> : null}
      {campaigns.length ? <CampaignList campaigns={campaigns} live={live} aiReady={aiReady} /> : null}

      {!building ? (
        <section className="card outreach-start">
          <div>
            <h2>New campaign</h2>
            <p>Three steps: who to email, what to say, then check and start. Nothing is sent until you start it.</p>
          </div>
          <button type="button" className="button button-primary" onClick={() => setBuilding(true)}><Icon name="plus" size={15} />Start a campaign</button>
        </section>
      ) : (
      <section className="card outreach-builder">
        <div className="card-header">
          <div>
            <h2>New campaign</h2>
            <p>Three steps. Your work is saved as you go; nothing is sent until you start it.</p>
          </div>
          {draft.people.length || draft.emails.length ? (
            <button type="button" className="text-button" onClick={() => {
              if (live && draft.id) void clearOutreachDraft(draft.id);
              setDraft(EMPTY);
            }}>Start over</button>
          ) : null}
        </div>

        <div className={`builder-step${openStep === 1 ? " is-open" : ""}`}>
          <h3>
            <button type="button" className="builder-step-toggle" aria-expanded={openStep === 1} onClick={() => setOpenStep(1)}>
              <span className="step-number">1</span>Who to email
              {openStep === 1 ? null : <small>{draft.people.length ? `${draft.people.length} ${draft.people.length === 1 ? "person" : "people"}` : "Not done yet"}</small>}
            </button>
          </h3>
          <div hidden={openStep !== 1}>
          <PeopleStep
            live={live}
            apollo={apollo.state === "connected"}
            buyer={props.buyer}
            people={draft.people}
            onAdd={(people) => {
              const note = addPeople(people);
              const first = people[0];
              if (first && !audience) setAudience([first.title, first.company ? "at companies like " + first.company : ""].filter(Boolean).join(" "));
              return note;
            }}
            onRemove={(email) => setDraft({ ...draft, people: draft.people.filter((person) => person.email !== email) })}
            onClear={() => setDraft({ ...draft, people: [] })}
          />
          {draft.people.length ? <button type="button" className="button builder-next" onClick={() => setOpenStep(2)}>Next: what to say<Icon name="arrowRight" size={15} /></button> : null}
          </div>
        </div>

        <div className={`builder-step${openStep === 2 ? " is-open" : ""}`}>
          <h3>
            <button type="button" className="builder-step-toggle" aria-expanded={openStep === 2} onClick={() => setOpenStep(2)}>
              <span className="step-number">2</span>What to say
              {openStep === 2 ? null : <small>{draft.emails.length ? `${draft.emails.length} email${draft.emails.length === 1 ? "" : "s"} written` : "Not done yet"}</small>}
            </button>
          </h3>
          <div hidden={openStep !== 2}>
          <EmailsStep
            live={live}
            aiReady={aiReady}
            emails={draft.emails}
            facts={draft.facts}
            signOff={signOff}
            audience={audience}
            onChange={(emails) => setDraft({ ...draft, emails })}
            onWritten={(written) => setDraft({ ...draft, emails: written.emails, facts: written.facts })}
          />
          {draft.emails.length ? <button type="button" className="button builder-next" onClick={() => setOpenStep(3)}>Next: check and start<Icon name="arrowRight" size={15} /></button> : null}
          </div>
        </div>

        <div className={`builder-step${openStep === 3 ? " is-open" : ""}`}>
          <h3>
            <button type="button" className="builder-step-toggle" aria-expanded={openStep === 3} onClick={() => setOpenStep(3)}>
              <span className="step-number">3</span>Check and start
              {openStep === 3 ? null : <small>{"Mailboxes, sending times and your OK"}</small>}
            </button>
          </h3>
          <div hidden={openStep !== 3}>
          <div className="step-body">
            {instantly.mailboxes.length ? (
              <fieldset className="filter-group">
                <legend>Send from</legend>
                <ul className="suggestion-list">
                  {instantly.mailboxes.map((mailbox) => (
                    <li key={mailbox.email}>
                      <label className={senders.includes(mailbox.email) ? "is-on" : ""}>
                        <input type="checkbox" disabled={!mailbox.ready} checked={senders.includes(mailbox.email)} onChange={() => setSenders(senders.includes(mailbox.email) ? senders.filter((item) => item !== mailbox.email) : [...senders, mailbox.email])} />
                        <span><strong>{mailbox.email}</strong><small>{mailbox.problem ?? (mailbox.warmupScore !== null ? `Warm-up score ${mailbox.warmupScore}` : "Ready")}</small></span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            ) : null}

            <div className="filter-row">
              <label className="field">
                <span>Emails per mailbox a day</span>
                <select value={perMailbox} onChange={(event) => setPerMailbox(Number(event.target.value))}>
                  {PER_MAILBOX.map((value) => <option key={value} value={value}>{value}{value === DEFAULT_PER_MAILBOX ? " (recommended)" : ""}</option>)}
                </select>
              </label>
              <label className="field field-grow">
                <span>Send in this time zone</span>
                <select value={timezone} onChange={(event) => setTimezone(event.target.value as TimezoneValue)}>
                  {TIMEZONES.map((zone) => <option key={zone.value} value={zone.value}>{zone.label}</option>)}
                </select>
              </label>
            </div>
            <p className="muted">
              Sends Monday to Friday, 9am to 5pm in that time zone{senders.length ? `, up to ${dailyLimit} emails a day` : ""}.
              {days > 1 ? ` First emails reach everyone in about ${days} working days.` : ""} Follow-ups stop as soon as someone replies.
            </p>

            <div className="field-row">
              <label className="field">
                <span>Your name</span>
                <input value={settings.senderName} maxLength={120} placeholder="e.g. Sam Rivera" onChange={(event) => setSettings({ ...settings, senderName: event.target.value })} onBlur={() => saveSettingsNow(settings)} />
              </label>
              <label className="field">
                <span>Booking link <em>(optional)</em></span>
                <input value={settings.bookingLink} maxLength={300} placeholder="https://cal.com/you/20min" onChange={(event) => setSettings({ ...settings, bookingLink: event.target.value })} onBlur={() => saveSettingsNow(settings)} />
              </label>
            </div>
            <label className="field">
              <span>Business postal address</span>
              <input value={settings.postalAddress} maxLength={300} placeholder="Street, city, postcode, country" onChange={(event) => setSettings({ ...settings, postalAddress: event.target.value })} onBlur={() => saveSettingsNow(settings)} />
            </label>

            <ul className="check-list start-checks">
              {checks.map((check) => (
                <li key={check.key} className={check.ok ? "ok" : check.blocking ? "is-blocking" : "is-warning"}>
                  <Icon name={check.ok ? "checkCircle" : "alert"} size={18} />
                  <strong>{check.label}</strong>
                  {check.detail ? <span>{check.detail}</span> : null}
                </li>
              ))}
            </ul>

            <label className="confirm-row">
              <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
              <span>These are business contacts I&rsquo;m allowed to email where they live, and I&rsquo;ll honour every request to stop.</span>
            </label>

            <label className="field">
              <span>Campaign name <em>(only you see it)</em></span>
              <input value={draft.name} maxLength={200} placeholder="e.g. Agency owners, London" onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            </label>

            {asking ? (
              <div className="fix-confirm" role="group" aria-label="Confirm sending">
                <p>Start sending to {draft.people.length} {draft.people.length === 1 ? "person" : "people"} from {senders.length} mailbox{senders.length === 1 ? "" : "es"}? Up to {dailyLimit} emails a day, on weekdays. You can pause it at any time.</p>
                <div className="fix-confirm-actions">
                  <button type="button" className="button button-primary" onClick={start} disabled={pending}>{pending ? "Starting…" : "Yes, start sending"}</button>
                  <button type="button" className="button" onClick={() => setAsking(false)} disabled={pending}>Cancel</button>
                </div>
              </div>
            ) : (
              <div className="tool-actions">
                <button type="button" className="button button-primary" disabled={!ready} onClick={() => setAsking(true)}><Icon name="send" size={15} />Start sending</button>
                {!ready ? <span className="muted">Fix the items marked above first.</span> : null}
              </div>
            )}
            {result ? <p className={result.ok ? "form-success" : "form-error"} role={result.ok ? "status" : "alert"}>{result.ok ? <Icon name="check" size={14} /> : null}{result.text}</p> : null}
          </div>
          </div>
        </div>
      </section>
      )}

      <ShowMore hint={`${apollo.state === "connected" ? "Apollo" : "Connect Apollo"} to find people, ${calcom.state === "connected" ? "Cal.com" : "connect Cal.com"} for bookings, and your do-not-email list`}>
        <div className="tool-grid">
          <ToolCard tool="apollo" state={apollo.state} live={live} />
          <ToolCard tool="calcom" state={calcom.state} live={live} />
        </div>
        <DoNotEmail live={live} entries={settings.doNotEmail} onSaved={(entries) => setSettings({ ...settings, doNotEmail: entries })} />
      </ShowMore>
    </>
  );
}

function DoNotEmail({ live, entries, onSaved }: { live: boolean; entries: string[]; onSaved: (entries: string[]) => void }) {
  const [text, setText] = useState(entries.join("\n"));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <details className="card do-not-email">
      <summary>
        <span><strong>Do-not-email list</strong><small className="muted">{entries.length} email{entries.length === 1 ? "" : "s"} and domains. Nobody on it is ever emailed.</small></span>
        <Icon name="chevronDown" size={16} />
      </summary>
      <div className="tool-body">
        <label className="field">
          <span>One email or domain per line <em>(e.g. your customers, competitors, people who said no)</em></span>
          <textarea rows={6} value={text} maxLength={200_000} placeholder={"name@company.com\ncompetitor.com"} onChange={(event) => setText(event.target.value)} />
        </label>
        <div className="tool-actions">
          <button type="button" className="button" disabled={pending} onClick={() => startTransition(async () => {
            if (!live) {
              setMessage({ ok: true, text: "Example only: nothing was saved." });
              return;
            }
            const saved = await saveDoNotEmail(text);
            setMessage(saved.ok ? { ok: true, text: saved.message } : { ok: false, text: saved.error });
            if (saved.ok) {
              onSaved(saved.data.entries);
              setText(saved.data.entries.join("\n"));
            }
          })}>{pending ? "Saving…" : "Save the list"}</button>
          <span className="muted">New entries are also added to Instantly&rsquo;s block list. People who reply asking to stop are added automatically.</span>
        </div>
        {message ? <p className={message.ok ? "form-success" : "form-error"} role={message.ok ? "status" : "alert"}>{message.text}</p> : null}
      </div>
    </details>
  );
}
