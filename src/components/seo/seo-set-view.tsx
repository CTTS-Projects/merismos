"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { checkSeoNow, deleteSeoSet, disconnectSearchConsole, saveSeoPublishing, setSeoPagesStatus, setSeoPublished, type SeoActionResult } from "@/app/actions/seo";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import { pageText, pageUrl, WATCH_LABELS, watchState, wordCount, type RowVerdict, type WatchState } from "@/lib/seo/rules";
import type { SeoPage, SeoSet } from "@/lib/seo/store";

type SearchConsole = { connected: boolean; expired: boolean; sites: { id: string; name: string; active: boolean }[] };

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const STATUS = { draft: { label: "Draft", tone: "neutral" }, approved: { label: "Approved", tone: "accent" }, blocked: { label: "Blocked", tone: "strong" } } as const;

/** One set of SEO pages: the row checks, writing, approving, publishing and the Google watch. */
export function SeoSetView({ set, pages, verdicts, live, searchConsole, googleReady, now }: { set: Omit<SeoSet, "rows">; pages: SeoPage[]; verdicts: RowVerdict[]; live: boolean; searchConsole: SearchConsole | null; googleReady: boolean; now: string }) {
  const router = useRouter();
  const [busy, startBusy] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [writing, setWriting] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showBlockedRows, setShowBlockedRows] = useState(false);
  const [baseUrl, setBaseUrl] = useState(set.baseUrl ?? "");
  const [siteUrl, setSiteUrl] = useState(set.siteUrl ?? "");
  const [confirmName, setConfirmName] = useState("");
  const stop = useRef(false);

  const okRows = verdicts.filter((verdict) => verdict.ok);
  const blockedRows = verdicts.filter((verdict) => !verdict.ok);
  const written = new Set(pages.map((page) => page.slug));
  const left = okRows.filter((verdict) => !written.has(verdict.slug)).length;
  const approved = pages.filter((page) => page.status === "approved");
  const drafts = pages.filter((page) => page.status === "draft");
  const nowDate = new Date(now);
  const states = approved.map((page) => watchState(page, set.publishedAt, nowDate));
  const tally = (state: WatchState) => states.filter((item) => item === state).length;

  function act(run: () => Promise<SeoActionResult | void>) {
    setNote(null);
    startBusy(async () => {
      const result = await run();
      if (result) setNote(result.ok ? { ok: true, text: result.message ?? "Done." } : { ok: false, text: result.error });
      router.refresh();
    });
  }

  async function writeAll() {
    setWriteError(null);
    setWriting(true);
    stop.current = false;
    let total = 0;
    let blocked = 0;
    try {
      while (!stop.current) {
        setProgress(total ? `Written ${total} so far. Writing the next few…` : "Writing the first few pages…");
        const response = await fetch(`/api/seo/${set.id}/write`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
        const body = (await response.json().catch(() => ({}))) as { written?: number; blocked?: number; remaining?: number; error?: string };
        if (!response.ok) throw new Error(body.error ?? "Writing the pages failed. Try again.");
        total += body.written ?? 0;
        blocked += body.blocked ?? 0;
        router.refresh();
        if (!body.remaining || !body.written) break;
      }
      setProgress(`Wrote ${total} page${total === 1 ? "" : "s"}${blocked ? `; ${blocked} didn't pass the checks and are marked Blocked` : ""}.`);
    } catch (caught) {
      setWriteError(caught instanceof Error ? caught.message : "Writing the pages failed. Try again.");
      setProgress(null);
    } finally {
      setWriting(false);
    }
  }

  async function writeAgain(slug: string) {
    setWriteError(null);
    setRetrying(slug);
    try {
      const response = await fetch(`/api/seo/${set.id}/write`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ retry: slug }) });
      const body = (await response.json().catch(() => ({}))) as { blocked?: number; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Writing the page failed. Try again.");
      setNote({ ok: !body.blocked, text: body.blocked ? "Written again, but it still doesn't pass the checks." : "Written again." });
      router.refresh();
    } catch (caught) {
      setWriteError(caught instanceof Error ? caught.message : "Writing the page failed. Try again.");
    } finally {
      setRetrying(null);
    }
  }

  const back = `/pages/seo/${set.id}`;
  const disabled = busy || writing || retrying !== null;
  return (
    <>
      {note ? <p className={note.ok ? "form-success" : "form-error"} role={note.ok ? "status" : "alert"}>{note.text}</p> : null}

      <section className="card">
        <div className="card-header">
          <div>
            <h2>{set.pattern}</h2>
            <p>{verdicts.length} rows: <strong>{okRows.length} pass the checks</strong>{blockedRows.length ? `, ${blockedRows.length} don't` : ""}. A row needs at least 3 details of its own, and at least 2 that differ from every row above it.</p>
          </div>
        </div>
        {blockedRows.length ? (
          <div className="tool-body">
            <ul className="seo-blocked">
              {(showBlockedRows ? blockedRows : blockedRows.slice(0, 4)).map((verdict) => (
                <li key={verdict.key + verdict.slug}><strong>{verdict.title || verdict.key || "(no name)"}</strong><span>{verdict.reasons.join(" ")}</span></li>
              ))}
            </ul>
            {blockedRows.length > 4 ? <button className="button button-small" type="button" onClick={() => setShowBlockedRows(!showBlockedRows)}>{showBlockedRows ? "Show fewer" : `Show all ${blockedRows.length}`}</button> : null}
            <p className="muted seo-note">To fix a row, add details to your spreadsheet and start a new set with it.</p>
          </div>
        ) : null}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2>Pages</h2>
            <p>Each page is written from its row and your approved facts, then checked again: at least 300 words, uses its row&rsquo;s details, and not too close to any other page.</p>
          </div>
        </div>
        <div className="tool-body">
          <div className="tool-actions">
            {writing ? (
              <button className="button" type="button" onClick={() => { stop.current = true; }}><Icon name="pause" size={15} />Stop after this batch</button>
            ) : (
              <button className={`button${left ? " button-primary" : ""}`} type="button" onClick={() => void writeAll()} disabled={disabled || !live || left === 0}>
                {left ? `Write ${left} page${left === 1 ? "" : "s"}` : "All rows are written"}
                {left ? <Icon name="arrowRight" size={16} /> : null}
              </button>
            )}
            {drafts.length ? <button className="button" type="button" onClick={() => act(() => setSeoPagesStatus(set.id, "all-drafts", "approved"))} disabled={disabled}><Icon name="check" size={15} />{drafts.length === 1 ? "Approve the draft" : `Approve all ${drafts.length} drafts`}</button> : null}
            <span className="muted">{live ? "About 1 cent a page. Every 6 pages count as one of today's 40 runs." : "Add your AI key to write pages."}</span>
          </div>
          {progress ? <p className="muted seo-note" role="status">{progress}</p> : null}
          {writeError ? <p className="form-error" role="alert">{writeError}</p> : null}
        </div>
        {pages.length ? (
          <ul className="seo-pages">
            {pages.map((page) => {
              const words = wordCount(pageText(page.content));
              const status = STATUS[page.status];
              const isOpen = open === page.slug;
              return (
                <li key={page.slug} className="seo-page">
                  <div className="seo-page-head">
                    <div className="seo-page-main">
                      <strong>{page.content.title}</strong>
                      <small>/{page.slug} · {words} words</small>
                      {page.problem ? <span className="seo-problem">{page.problem}</span> : null}
                      {page.content.unapproved?.length ? <span className="seo-problem">Relies on something you haven&rsquo;t approved: {page.content.unapproved.join("; ")}</span> : null}
                    </div>
                    <StatusPill label={status.label} tone={status.tone} />
                    <div className="seo-page-actions">
                      <button className="button button-small" type="button" onClick={() => setOpen(isOpen ? null : page.slug)} aria-expanded={isOpen}>{isOpen ? "Hide" : "Read it"}</button>
                      {page.status === "draft" ? <button className="button button-small" type="button" onClick={() => act(() => setSeoPagesStatus(set.id, [page.slug], "approved"))} disabled={disabled}>Approve</button> : null}
                      {page.status === "approved" ? <button className="button button-small" type="button" onClick={() => act(() => setSeoPagesStatus(set.id, [page.slug], "draft"))} disabled={disabled}>Back to draft</button> : null}
                      {page.status !== "approved" ? <button className="button button-small" type="button" onClick={() => void writeAgain(page.slug)} disabled={disabled || !live}>{retrying === page.slug ? "Writing…" : "Write again"}</button> : null}
                    </div>
                  </div>
                  {isOpen ? (
                    <article className="seo-preview">
                      <p className="seo-meta"><span>{page.content.title}</span><small>{page.content.meta}</small></p>
                      <h3>{page.content.h1}</h3>
                      {page.content.intro.split(/\n{2,}/).map((part, index) => <p key={index}>{part}</p>)}
                      {page.content.sections.map((section) => (
                        <div key={section.heading}>
                          <h4>{section.heading}</h4>
                          {section.body.split(/\n{2,}/).map((part, index) => <p key={index}>{part}</p>)}
                        </div>
                      ))}
                      {page.content.faq.length ? <h4>Questions</h4> : null}
                      {page.content.faq.map((item) => <p key={item.q}><strong>{item.q}</strong><br />{item.a}</p>)}
                      {page.content.cta ? <p><strong>{page.content.cta}</strong></p> : null}
                    </article>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2>Put them on your website</h2>
            <p>The pages belong on your own website, so they help your site in Google. Download the approved ones and add them to your site.</p>
          </div>
        </div>
        <div className="tool-body">
          <label className="field">
            <span>The folder they&rsquo;ll live in on your website</span>
            <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://www.example.com/for/" maxLength={300} disabled={disabled} />
          </label>
          {searchConsole?.connected && searchConsole.sites.length ? (
            <label className="field">
              <span>Search Console property for this website</span>
              <select value={siteUrl} onChange={(event) => setSiteUrl(event.target.value)} disabled={disabled}>
                <option value="">Pick it for me</option>
                {searchConsole.sites.filter((site) => site.active).map((site) => <option key={site.id} value={site.id}>{site.id}</option>)}
              </select>
            </label>
          ) : null}
          <div className="tool-actions">
            <button className="button" type="button" onClick={() => act(() => saveSeoPublishing(set.id, { baseUrl, siteUrl: siteUrl || null }))} disabled={disabled}>Save</button>
            {set.baseUrl && approved[0] ? <span className="muted">e.g. {pageUrl(set.baseUrl, approved[0].slug)}</span> : null}
          </div>
          <div className="tool-actions">
            <a className={`button${approved.length ? "" : " is-disabled"}`} href={approved.length ? `/api/seo/${set.id}/export?file=csv` : undefined} aria-disabled={!approved.length}><Icon name="fileText" size={15} />Download {approved.length} approved page{approved.length === 1 ? "" : "s"} (CSV)</a>
            <a className={`button${approved.length && set.baseUrl ? "" : " is-disabled"}`} href={approved.length && set.baseUrl ? `/api/seo/${set.id}/export?file=sitemap` : undefined} aria-disabled={!approved.length || !set.baseUrl}><Icon name="network" size={15} />Download sitemap</a>
          </div>
          <ul className="seo-howto">
            <li><strong>Webflow:</strong> make a CMS collection with these fields, then Import CSV.</li>
            <li><strong>WordPress:</strong> import the CSV with a plugin such as WP All Import, as pages under the folder above.</li>
            <li><strong>Anything else:</strong> each row has the page&rsquo;s title, description and HTML, ready to paste.</li>
            <li>Then add the sitemap in Search Console (Sitemaps), so Google finds the pages sooner.</li>
          </ul>
          <div className="tool-actions">
            {set.publishedAt ? (
              <>
                <span className="muted">Live since {dateFormat.format(new Date(set.publishedAt))}.</span>
                <button className="button button-small" type="button" onClick={() => act(() => setSeoPublished(set.id, false))} disabled={disabled}>They&rsquo;re not live</button>
              </>
            ) : (
              <button className="button button-primary" type="button" onClick={() => act(() => setSeoPublished(set.id, true))} disabled={disabled || !approved.length || !set.baseUrl}>They&rsquo;re live on my website</button>
            )}
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2>Watch them in Google</h2>
            <p>For 60 days after they go live, Merismos checks Google Search Console every morning and flags pages Google doesn&rsquo;t show, or stops showing. Read-only.</p>
          </div>
        </div>
        <div className="tool-body">
          {!googleReady ? <p className="muted">Needs the Google app set up first (GOOGLE_ADS_CLIENT_ID and GOOGLE_ADS_CLIENT_SECRET).</p> : null}
          {searchConsole?.connected && !searchConsole.expired ? (
            <>
              {set.siteUrl ? <p className="muted seo-note">Property: <strong>{set.siteUrl}</strong>{set.watchedAt ? ` · checked ${dateFormat.format(new Date(set.watchedAt))}` : ""}</p> : <p className="muted seo-note">Save the folder above to pick the property for this website.</p>}
              {set.watchProblem ? <p className="form-error" role="alert">{set.watchProblem}</p> : null}
              <div className="tool-actions">
                <button className="button" type="button" onClick={() => act(() => checkSeoNow(set.id))} disabled={disabled || !set.publishedAt || !set.siteUrl}><Icon name="refresh" size={15} />Check now</button>
                <button className="button button-small" type="button" onClick={() => act(() => disconnectSearchConsole())} disabled={disabled}>Disconnect Search Console</button>
              </div>
            </>
          ) : (
            <div className="tool-actions">
              <a className={`button button-primary${googleReady ? "" : " is-disabled"}`} href={googleReady ? `/api/connect/search_console/start?back=${encodeURIComponent(back)}` : undefined}>{searchConsole?.expired ? "Reconnect Search Console" : "Connect Google Search Console"}<Icon name="arrowRight" size={16} /></a>
              <span className="muted">Sign in with the Google login that has your website in Search Console.</span>
            </div>
          )}
        </div>
        {set.publishedAt && approved.length ? (
          <>
            <p className="seo-tally">
              <span>{WATCH_LABELS.showing}: <strong>{tally("showing")}</strong></span>
              <span>{WATCH_LABELS.waiting}: <strong>{tally("waiting")}</strong></span>
              <span>{WATCH_LABELS["not-showing"]}: <strong>{tally("not-showing")}</strong></span>
              <span>{WATCH_LABELS.dropped}: <strong>{tally("dropped")}</strong></span>
            </p>
            <div className="table-scroll">
              <table className="data-table seo-watch">
                <thead><tr><th>Page</th><th>In Google</th><th>Shown</th><th>Clicks</th><th>Average position</th></tr></thead>
                <tbody>
                  {approved.map((page, index) => (
                    <tr key={page.slug} className={states[index] === "dropped" || states[index] === "not-showing" ? "is-flagged" : undefined}>
                      <td>{page.content.title}</td>
                      <td>{WATCH_LABELS[states[index]]}</td>
                      <td>{page.impressions.toLocaleString("en-GB")}</td>
                      <td>{page.clicks.toLocaleString("en-GB")}</td>
                      <td>{page.position ?? "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section>

      <section className="card danger-zone">
        <div className="tool-body">
          <label className="field">
            <span>Remove this set and its pages: type its name, &ldquo;{set.name}&rdquo;</span>
            <input value={confirmName} onChange={(event) => setConfirmName(event.target.value)} disabled={disabled} />
          </label>
          <div className="tool-actions">
            <button className="button" type="button" onClick={() => act(() => deleteSeoSet(set.id, confirmName))} disabled={disabled || confirmName.trim() !== set.name}><Icon name="trash" size={15} />Remove set</button>
            <span className="muted">Download the pages first if you need them. Pages already on your website stay there.</span>
          </div>
        </div>
      </section>
    </>
  );
}
