"use client";

import { ActionButton } from "@/components/action-button";
import { useState, useTransition } from "react";
import { markCustomer, stopLeadEmails } from "@/app/actions/follow-ups";
import { deleteLead, deletePage, pickWinner, savePage, setPageStatus, type PageActionResult } from "@/app/actions/pages";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import { CopyButton } from "@/components/research/shared";
import type { AbVerdict, LandingVersion } from "@/lib/pages/rules";
import type { LeadRecord, PageSummary } from "@/lib/pages/store";

const STATUS = { live: { label: "Live", tone: "accent" }, draft: { label: "Draft", tone: "neutral" }, paused: { label: "Off", tone: "neutral" } } as const;
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const rate = (views: number, leads: number) => (views ? `${((Math.min(leads, views) / views) * 100).toFixed(1)}%` : "–");

type Draft = Omit<LandingVersion, "points"> & { points: string };

function toDraft(version: LandingVersion): Draft {
  return { ...version, points: version.points.join("\n") };
}

export function PageEditor({ page, url, verdict, leads, leadCount }: { page: PageSummary; url: string; verdict: AbVerdict; leads: LeadRecord[]; leadCount: number }) {
  const [name, setName] = useState(page.name);
  const [versions, setVersions] = useState<Draft[]>(page.versions.map(toDraft));
  const [askCompany, setAskCompany] = useState(page.askCompany);
  const [askMessage, setAskMessage] = useState(page.askMessage);
  const [notify, setNotify] = useState(page.notify);
  const [privacyUrl, setPrivacyUrl] = useState(page.privacyUrl ?? "");
  const [dirty, setDirty] = useState(false);
  const [result, setResult] = useState<PageActionResult | null>(null);
  const [pending, start] = useTransition();
  const [pendingAction, setPendingAction] = useState<"save" | "publish" | "pause" | "winner" | "restart">("save");

  function run(kind: typeof pendingAction, action: () => Promise<PageActionResult>) {
    setPendingAction(kind);
    setResult(null);
    start(async () => {
      try {
        const outcome = await action();
        setResult(outcome);
        if (outcome.ok && kind === "save") setDirty(false);
      } catch {
        setResult({ ok: false, error: "Couldn't update the page. Try again." });
      }
    });
  }

  function change(index: number, patch: Partial<Draft>) {
    setVersions((current) => current.map((version, at) => (at === index ? { ...version, ...patch } : version)));
    setDirty(true);
  }

  function save() {
    run("save", () =>
      savePage(page.id, {
        name,
        versions: versions.map((version) => ({ ...version, points: version.points.split("\n").map((line) => line.trim()).filter(Boolean) })),
        askCompany,
        askMessage,
        notify,
        privacyUrl,
      }),
    );
  }

  function addVersionB() {
    const a = versions[0];
    setVersions([a, { ...a, key: "b", angle: "Second idea", headline: a.headline, facts: [] }]);
    setDirty(true);
  }

  const status = STATUS[page.status];
  const live = page.status === "live";
  const totalViews = page.stats.a.views + page.stats.b.views;
  const adUrl = `${url}?utm_source=meta&utm_campaign=your-campaign`;

  return (
    <>
      <header className="page-header pages-head">
        <div>
          <h1>{page.name}</h1>
          <p className="page-description pages-url">
            <StatusPill label={status.label} tone={status.tone} />
            <a href={url} target="_blank" rel="noreferrer" className="source-link">{url.replace(/^https?:\/\//, "")}<Icon name="external" size={12} /></a>
            <CopyButton text={url} label="Copy address" />
          </p>
        </div>
        <div className="pages-head-actions">
          {live ? (
            <ActionButton className="button" busy={pending && pendingAction === "pause"} busyLabel="Turning off…" disabled={pending} onClick={() => run("pause", () => setPageStatus(page.id, "paused"))}><Icon name="pause" size={16} />Turn off</ActionButton>
          ) : (
            <ActionButton className="button button-primary" busy={pending && pendingAction === "publish"} busyLabel="Publishing…" disabled={pending || dirty} title={dirty ? "Save your changes first" : undefined} onClick={() => run("publish", () => setPageStatus(page.id, "live"))}><Icon name="play" size={16} />Put it live</ActionButton>
          )}
        </div>
      </header>
      {result ? <p className={result.ok ? "form-success" : "form-error"} role={result.ok ? "status" : "alert"}>{result.ok ? result.message : result.error}</p> : null}
      {!live ? <p className="muted pages-hint">Visitors can&rsquo;t see the page until you put it live. You can preview each version below.</p> : <p className="muted pages-hint">Use the address in your ads. Add <code>utm_source</code> and <code>utm_campaign</code> so each lead shows where it came from, e.g. <code>{adUrl.replace(/^https?:\/\//, "")}</code>.</p>}

      <section className="card">
        <div className="card-header"><div><h2>Results</h2><p>{verdict.message}</p></div></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Version</th><th>Visitors</th><th>Leads</th><th>Leads per visitor</th><th /></tr></thead>
            <tbody>
              {page.versions.map((version) => (
                <tr key={version.key}>
                  <td className="table-primary">{version.key.toUpperCase()}: {version.angle || "untitled"}{page.winner === version.key ? " (shown to everyone)" : ""}</td>
                  <td>{page.stats[version.key].views.toLocaleString("en-US")}</td>
                  <td>{page.stats[version.key].leads.toLocaleString("en-US")}</td>
                  <td>{rate(page.stats[version.key].views, page.stats[version.key].leads)}</td>
                  <td className="table-actions">
                    {page.versions.length === 2 && page.winner !== version.key ? (
                      <ActionButton className={`button button-small${verdict.state === "winner" && verdict.leader === version.key ? " button-primary" : ""}`} busy={pending && pendingAction === "winner"} busyLabel="Updating versions…" disabled={pending} onClick={() => run("winner", () => pickWinner(page.id, version.key))}>Show {version.key.toUpperCase()} to everyone</ActionButton>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {page.winner && page.versions.length === 2 ? (
          <div className="tool-body"><ActionButton className="button button-small" busy={pending && pendingAction === "restart"} busyLabel="Restarting test…" disabled={pending} onClick={() => run("restart", () => pickWinner(page.id, null))}>Test both versions again</ActionButton></div>
        ) : null}
        {totalViews === 0 ? <p className="muted pages-note">Visitors are counted once each. Previews aren&rsquo;t counted.</p> : null}
      </section>

      {versions.map((version, index) => (
        <section key={version.key} className="card">
          <div className="card-header">
            <div><h2>Version {version.key.toUpperCase()}</h2><p>{index === 0 ? "What visitors see." : "Half of visitors see this one, until you pick a winner."}</p></div>
            <div className="version-actions">
              <a className="button button-small" href={`${url}?preview=${version.key}`} target="_blank" rel="noreferrer"><Icon name="eye" size={14} />Preview</a>
              {index === 1 ? <button className="button button-small" type="button" onClick={() => { setVersions([versions[0]]); setDirty(true); }}>Remove version B</button> : null}
            </div>
          </div>
          <div className="tool-body">
            <label className="field"><span>Idea (only you see this)</span><input value={version.angle} maxLength={40} onChange={(event) => change(index, { angle: event.target.value })} /></label>
            <label className="field"><span>Headline</span><input value={version.headline} maxLength={90} onChange={(event) => change(index, { headline: event.target.value })} /></label>
            <label className="field"><span>Under the headline</span><textarea rows={2} value={version.subhead} maxLength={240} onChange={(event) => change(index, { subhead: event.target.value })} /></label>
            <label className="field"><span>Points (one per line, up to 4)</span><textarea rows={4} value={version.points} onChange={(event) => change(index, { points: event.target.value })} /></label>
            <label className="field"><span>Button</span><input value={version.cta} maxLength={32} onChange={(event) => change(index, { cta: event.target.value })} /></label>
            {version.facts.length ? (
              <details className="aifix-facts">
                <summary>Approved facts this version uses ({version.facts.length})</summary>
                <ul>{version.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
              </details>
            ) : <small className="muted">If you add numbers or promises, make sure they&rsquo;re true: they aren&rsquo;t checked against your approved facts.</small>}
          </div>
        </section>
      ))}
      {versions.length === 1 ? (
        <section className="card add-version">
          <div className="tool-body">
            <p><strong>Test a second version?</strong> Half of visitors see each one, and Merismos tells you when one clearly brings more leads.</p>
            <div><button className="button" type="button" onClick={addVersionB}><Icon name="split" size={16} />Add version B</button></div>
          </div>
        </section>
      ) : null}

      <section className="card">
        <div className="card-header"><div><h2>The form</h2><p>Visitors always give their email. Their name is optional.</p></div></div>
        <div className="tool-body">
          <label className="field"><span>Page name (only you see this)</span><input value={name} maxLength={120} onChange={(event) => { setName(event.target.value); setDirty(true); }} /></label>
          <label className="check-field"><input type="checkbox" checked={askCompany} onChange={(event) => { setAskCompany(event.target.checked); setDirty(true); }} />Ask for their company</label>
          <label className="check-field"><input type="checkbox" checked={askMessage} onChange={(event) => { setAskMessage(event.target.checked); setDirty(true); }} />Let them add a message</label>
          <label className="check-field"><input type="checkbox" checked={notify} onChange={(event) => { setNotify(event.target.checked); setDirty(true); }} />Email the owners when someone leaves their details</label>
          <label className="field"><span>Your privacy policy link (recommended)</span><input value={privacyUrl} placeholder="https://yourwebsite.com/privacy" maxLength={500} onChange={(event) => { setPrivacyUrl(event.target.value); setDirty(true); }} /></label>
        </div>
      </section>

      <div className={`save-bar${dirty ? " dirty" : ""}`}>
        <span>{dirty ? "You have changes that aren't saved." : "All changes saved."}</span>
        <ActionButton className="button button-primary" busy={pending && pendingAction === "save"} busyLabel="Saving…" disabled={pending || !dirty} onClick={save}>Save changes</ActionButton>
      </div>

      <LeadsCard pageId={page.id} leads={leads} leadCount={leadCount} twoVersions={page.versions.length === 2} />
      <RemovePage pageId={page.id} name={page.name} />
    </>
  );
}

function LeadsCard({ pageId, leads, leadCount, twoVersions }: { pageId: string; leads: LeadRecord[]; leadCount: number; twoVersions: boolean }) {
  const [removed, setRemoved] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const shown = leads.filter((lead) => !removed.includes(lead.id));

  function act(action: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) {
    setError(null);
    setNotice(null);
    start(async () => {
      const result = await action();
      if (result.ok) setNotice(result.message);
      else setError(result.error);
    });
  }

  function remove(id: string) {
    setError(null);
    start(async () => {
      const result = await deleteLead(id);
      if (result.ok) setRemoved((current) => [...current, id]);
      else setError(result.error);
      setConfirming(null);
    });
  }

  return (
    <section className="card">
      <div className="card-header">
        <div><h2>Leads ({Math.max(0, leadCount - removed.length)})</h2><p>People who left their details. Reply to them directly.</p></div>
        {leadCount ? <a className="button button-small" href={`/api/pages/${pageId}/leads`} download><Icon name="arrowDownRight" size={14} />Download all (CSV)</a> : null}
      </div>
      {error ? <p className="form-error pages-note" role="alert">{error}</p> : null}
      {notice ? <p className="form-success pages-note" role="status">{notice}</p> : null}
      {shown.length === 0 ? (
        <p className="muted pages-note">No leads yet.</p>
      ) : (
        <ul className="lead-rows">
          {shown.map((lead) => (
            <li key={lead.id} className="lead-row">
              <div className="lead-main">
                <strong>{lead.name ?? lead.email}</strong>
                <a href={`mailto:${lead.email}`}>{lead.email}</a>
                {lead.company ? <span>{lead.company}</span> : null}
                {lead.message ? <p>{lead.message}</p> : null}
                <small>{date.format(new Date(lead.createdAt))} · {lead.source}{twoVersions && lead.version ? ` · version ${lead.version.toUpperCase()}` : ""}</small>
                {lead.followUp || lead.customer ? <small>{lead.customer ? <strong className="lead-customer">Customer</strong> : null}{lead.customer && lead.followUp ? " · " : ""}{lead.followUp}</small> : null}
                <span className="lead-actions">
                  <button className="button button-small" type="button" disabled={pending} onClick={() => act(() => markCustomer(lead.id, !lead.customer))}>{lead.customer ? "Not a customer" : "Became a customer"}</button>
                  {lead.canStop && !lead.customer ? <button className="button button-small" type="button" disabled={pending} onClick={() => act(() => stopLeadEmails(lead.id))}>Stop emails</button> : null}
                </span>
              </div>
              {confirming === lead.id ? (
                <span className="lead-confirm">
                  <button className="button button-small button-primary" type="button" disabled={pending} onClick={() => remove(lead.id)}>Remove for good</button>
                  <button className="button button-small" type="button" onClick={() => setConfirming(null)}>Keep</button>
                </span>
              ) : (
                <button className="button button-small" type="button" onClick={() => setConfirming(lead.id)}>Remove</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {leadCount > leads.length ? <p className="muted pages-note">Showing the newest {leads.length}. Download the CSV for all of them.</p> : null}
    </section>
  );
}

function RemovePage({ pageId, name }: { pageId: string; name: string }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <details className="card more-detail">
      <summary><span>Remove this page</span><Icon name="chevronDown" size={16} /></summary>
      <div className="tool-body">
        <p className="muted">The address stops working, and its numbers and leads are deleted. Download the leads first if you need them. Type <strong>{name}</strong> to confirm.</p>
        <label className="field"><span className="sr-only">Page name</span><input value={typed} onChange={(event) => setTyped(event.target.value)} /></label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div>
          <button className="button button-primary" type="button" disabled={pending || typed.trim() !== name} onClick={() => start(async () => { const result = await deletePage(pageId, typed); if (result && !result.ok) setError(result.error); })}>
            Remove page
          </button>
        </div>
      </div>
    </details>
  );
}

