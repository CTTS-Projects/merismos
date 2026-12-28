"use client";

import { ActionButton } from "@/components/action-button";
import Link from "next/link";
import { useState, useTransition } from "react";
import { saveMediaKit, setMediaKitPublished } from "@/app/actions/publicity";
import { Icon } from "@/components/icon";
import { CopyButton, Progress, RunMetaLine } from "@/components/research/shared";
import { runStream } from "@/lib/ndjson";
import { isEmail, mediaKitMissing, NEWS_KINDS, pitchMailto, PUBLICITY_LIMITS, releaseBody, releaseText, type Journalist, type MediaKitContent, type MediaListResult, type NewsKind, type PressReleaseResult } from "@/lib/publicity/rules";

/**
 * Publicity: a press release from your news, journalists who cover your
 * market with a pitch for each (sent from your own email), and a media kit
 * page to point them to.
 */

export type MediaKitState = { slug: string; published: boolean; content: MediaKitContent } | null;

type Props = {
  initialRelease: PressReleaseResult | null;
  initialList: MediaListResult | null;
  kit: MediaKitState;
  defaults: MediaKitContent;
  approvedClaims: string[];
  live: boolean;
  aiReady: boolean;
  hasLogo: boolean;
  contactEmail: string;
};

const today = () => new Date().toISOString().slice(0, 10);

function Facts({ claimsUsed, unapproved }: { claimsUsed: string[]; unapproved: string[] }) {
  if (unapproved.length) return <p className="draft-warning"><Icon name="alert" size={14} />Uses something you haven&rsquo;t approved: {unapproved.join("; ")}. Check it before sending.</p>;
  if (claimsUsed.length) return <p className="draft-facts"><Icon name="check" size={14} />Only states approved facts and your news</p>;
  return null;
}

export function PublicityTool({ initialRelease, initialList, kit, defaults, approvedClaims, live, aiReady, hasLogo, contactEmail }: Props) {
  const [news, setNews] = useState(initialRelease?.news ?? "");
  const [kind, setKind] = useState<NewsKind>(initialRelease?.kind ?? "launch");
  const [date, setDate] = useState(today);
  const [city, setCity] = useState("");
  const [quoteBy, setQuoteBy] = useState(initialRelease?.release.quote.by ?? "");
  const [contact, setContact] = useState(initialRelease?.release.contact ?? contactEmail);
  const [release, setRelease] = useState<PressReleaseResult | null>(initialRelease);
  const [writing, setWriting] = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);

  const [list, setList] = useState<MediaListResult | null>(initialList);
  const [progress, setProgress] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const [content, setContent] = useState<MediaKitContent>(kit?.content ?? defaults);

  async function writeRelease() {
    setReleaseError(null);
    if (news.trim().length < 10) return setReleaseError("Say what the news is in a sentence or two.");
    setWriting(true);
    try {
      const response = await fetch("/api/publicity/release", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ news, kind, date, city, quoteBy, contact }) });
      const data = (await response.json()) as PressReleaseResult & { error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? "Writing the press release failed.");
      setRelease(data);
    } catch (caught) {
      setReleaseError(caught instanceof Error ? caught.message : "Writing the press release failed.");
    } finally {
      setWriting(false);
    }
  }

  async function findJournalists() {
    setListError(null);
    setProgress("Starting");
    try {
      setList(await runStream<MediaListResult>("/api/publicity/journalists", { news }, setProgress));
    } catch (caught) {
      setListError(caught instanceof Error ? caught.message : "Finding journalists failed.");
    } finally {
      setProgress(null);
    }
  }

  const text = release ? releaseText(release.release) : "";

  return (
    <>
      <section className="card tool-input">
        <div className="card-header"><div><h2>Press release</h2><p>Tell Merismos your news. It writes a release in the standard format, using only your news and the facts you approved.</p></div></div>
        <div className="tool-body">
          <label className="field">
            <span>What&rsquo;s the news?</span>
            <textarea rows={3} value={news} maxLength={PUBLICITY_LIMITS.news} placeholder="e.g. We're opening a second studio in Manchester in January." onChange={(event) => setNews(event.target.value)} />
          </label>
          <div className="filter-row">
            <label className="field">
              <span>What kind of news</span>
              <select value={kind} onChange={(event) => setKind(event.target.value as NewsKind)}>{NEWS_KINDS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
            </label>
            <label className="field"><span>Date</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
            <label className="field field-grow"><span>City <em>(optional)</em></span><input value={city} maxLength={PUBLICITY_LIMITS.city} placeholder="e.g. Manchester" onChange={(event) => setCity(event.target.value)} /></label>
          </div>
          <div className="filter-row">
            <label className="field field-grow"><span>The quote is from</span><input value={quoteBy} maxLength={160} placeholder="e.g. Sam Lee, founder of Acme Studio" onChange={(event) => setQuoteBy(event.target.value)} /></label>
            <label className="field field-grow"><span>Media contact</span><input value={contact} maxLength={200} placeholder="Name, email or phone" onChange={(event) => setContact(event.target.value)} /></label>
          </div>
          {releaseError ? <p className="form-error" role="alert">{releaseError}</p> : null}
          <div className="tool-actions">
            <ActionButton className="button button-primary" onClick={() => void writeRelease()} busy={writing} busyLabel="Writing press release…">
              {release?.mode === "live" ? "Write it again" : "Write the press release"} <Icon name="arrowRight" size={16} />
            </ActionButton>
            <span className="muted">{live && aiReady ? "About 20 seconds, 1–3 cents." : "You'll see an example until you sign in and add your AI key."}</span>
          </div>
        </div>
      </section>

      {release ? (
        <section className="card press-release">
          <RunMetaLine meta={release} />
          <p className="eyebrow">For immediate release</p>
          <h2>{release.release.headline}</h2>
          <p className="press-sub">{release.release.subhead}</p>
          {release.release.paragraphs.map((paragraph, index) => <p key={index}>{index === 0 ? <strong>{release.release.dateline} — </strong> : null}{paragraph}</p>)}
          {release.release.quote.text ? <blockquote>&ldquo;{release.release.quote.text}&rdquo; said {release.release.quote.by}.</blockquote> : null}
          <p className="draft-warning"><Icon name="alert" size={14} />The quote is in your name. Change it to what you&rsquo;d really say before sending.</p>
          <h3>About</h3>
          <p>{release.release.about}</p>
          <h3>Media contact</h3>
          <p>{release.release.contact || "Add a media contact above."}</p>
          <Facts claimsUsed={release.release.claimsUsed} unapproved={release.release.unapproved} />
          <div className="draft-actions">
            <CopyButton text={text} label="Copy the release" />
            <a className="button button-small" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`} download="press-release.txt">Download (.txt)</a>
            <button className="button button-small" type="button" onClick={() => setContent({ ...content, release: { headline: release.release.headline, text: releaseBody(release.release) } })} disabled={!live}>Put it on my media kit</button>
          </div>
        </section>
      ) : null}

      <section className="card tool-input">
        <div className="card-header"><div><h2>Journalists to pitch</h2><p>Finds journalists, newsletters and podcasts that recently covered your market or your competitors, with a short pitch for each that mentions their piece.</p></div></div>
        <div className="tool-body">
          <p className="muted">{news.trim() ? "Pitches your news from the press release box above." : "No news written above, so the pitches offer you as an example or source for stories they already write."}</p>
          {listError ? <p className="form-error" role="alert">{listError}</p> : null}
          <div className="tool-actions">
            <button className="button button-primary" type="button" onClick={() => void findJournalists()} disabled={progress !== null}>
              {progress ? "Working…" : list?.mode === "live" ? "Look again" : "Find journalists"}
              {progress ? null : <Icon name="arrowRight" size={16} />}
            </button>
            <span className="muted">{live && aiReady ? "About 2 minutes, 20–40 cents." : "Shows an example."}</span>
          </div>
          {progress ? <Progress message={progress} /> : null}
        </div>
      </section>

      {list ? (
        <section className="card">
          <RunMetaLine meta={list} />
          {list.journalists.length ? (
            <>
              <p className="tool-body muted">Merismos never guesses email addresses. Find theirs on their contact page or profile, then send from your own email: each pitch opens in your email app, ready to read and send.</p>
              <ul className="journalist-list">{list.journalists.map((item, index) => <JournalistRow key={index} item={item} />)}</ul>
            </>
          ) : (
            <p className="tool-body muted">No one could be traced to a recent piece about your market. Try again with your news filled in, or after adding competitors.</p>
          )}
        </section>
      ) : null}

      <MediaKitEditor kit={kit} content={content} setContent={setContent} approvedClaims={approvedClaims} live={live} hasLogo={hasLogo} />
    </>
  );
}

function JournalistRow({ item }: { item: Journalist }) {
  const [email, setEmail] = useState("");
  const [body, setBody] = useState(item.pitch.body);
  const valid = isEmail(email);
  return (
    <li className="journalist">
      <div className="journalist-head">
        <strong>{item.name}</strong>
        <span className="muted">{item.outlet} · {item.kind}</span>
      </div>
      <p>{item.covers}</p>
      <p className="muted">Recent: {item.recentLink ? <a className="text-link" href={item.recentLink} target="_blank" rel="noopener noreferrer">{item.recentTitle}<Icon name="external" size={13} /></a> : item.recentTitle}</p>
      <p className="muted">Why them: {item.whyThem}</p>
      <details className="journalist-pitch">
        <summary>Pitch: {item.pitch.subject}</summary>
        <textarea rows={7} value={body} onChange={(event) => setBody(event.target.value)} aria-label={`Pitch to ${item.name}`} />
        <Facts claimsUsed={item.claimsUsed} unapproved={item.unapproved} />
        <div className="journalist-send">
          <input type="email" value={email} placeholder="Their email address" aria-label={`${item.name}'s email address`} onChange={(event) => setEmail(event.target.value)} />
          {valid ? <a className="button button-primary button-small" href={pitchMailto(email, item.pitch.subject, body)}>Open in my email</a> : <span className="button button-small is-disabled" aria-disabled="true">Open in my email</span>}
          <CopyButton text={`${item.pitch.subject}\n\n${body}`} label="Copy" />
          {item.contactLink ? <a className="text-link" href={item.contactLink} target="_blank" rel="noopener noreferrer">Their contact page<Icon name="external" size={13} /></a> : null}
        </div>
      </details>
    </li>
  );
}

function MediaKitEditor({ kit, content, setContent, approvedClaims, live, hasLogo }: { kit: MediaKitState; content: MediaKitContent; setContent: (content: MediaKitContent) => void; approvedClaims: string[]; live: boolean; hasLogo: boolean }) {
  const [state, setState] = useState<{ slug: string; published: boolean } | null>(kit ? { slug: kit.slug, published: kit.published } : null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const missing = mediaKitMissing(content);
  const pageUrl = state ? `/m/${state.slug}` : null;
  const links = [...content.links, ...Array.from({ length: Math.max(0, Math.min(PUBLICITY_LIMITS.links, content.links.length + 1) - content.links.length) }, () => ({ label: "", url: "" }))];

  const set = (patch: Partial<MediaKitContent>) => setContent({ ...content, ...patch });
  const toggleFact = (fact: string) => set({ facts: content.facts.includes(fact) ? content.facts.filter((item) => item !== fact) : [...content.facts, fact].slice(0, PUBLICITY_LIMITS.facts) });
  const setLink = (index: number, patch: Partial<{ label: string; url: string }>) => {
    const next = links.map((link, at) => (at === index ? { ...link, ...patch } : link)).filter((link) => link.url || link.label);
    set({ links: next.slice(0, PUBLICITY_LIMITS.links) });
  };

  function save() {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await saveMediaKit(content);
      if (!result.ok) return setError(result.error);
      setState({ slug: result.slug, published: result.published });
      setMessage("Saved.");
    });
  }

  function publish(on: boolean) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const saved = await saveMediaKit(content);
      if (!saved.ok) return setError(saved.error);
      const result = await setMediaKitPublished(on);
      if (!result.ok) return setError(result.error);
      setState({ slug: result.slug, published: result.published });
      setMessage(on ? "Published. Anyone with the link can see it." : "Hidden. Only people in your business can see it.");
    });
  }

  return (
    <section className="card tool-input media-kit-editor">
      <div className="card-header">
        <div>
          <h2>Media kit</h2>
          <p>One page with everything a journalist needs: what you do, key facts, the founder, your latest news, your logo and colours, and who to contact.</p>
        </div>
      </div>
      <div className="tool-body">
        {state ? (
          <p className={state.published ? "inline-notice done" : "inline-notice"} role="status">
            <Icon name={state.published ? "check" : "eye"} size={15} />
            <span>{state.published ? <><strong>Published</strong> at </> : <><strong>Not published.</strong> Preview: </>}<a className="text-link" href={pageUrl!} target="_blank" rel="noopener">merismos.io{pageUrl}<Icon name="external" size={13} /></a></span>
          </p>
        ) : null}
        <p className="muted">{hasLogo ? "Your logo and colours come from your " : "Add your logo and colours in your "}<Link className="text-link" href="/brand">brand kit</Link>.</p>
        <label className="field"><span>In one line</span><input value={content.oneLiner} maxLength={PUBLICITY_LIMITS.oneLiner} placeholder="e.g. Brand design for small businesses, from logo to launch." onChange={(event) => set({ oneLiner: event.target.value })} /></label>
        <label className="field"><span>About</span><textarea rows={4} value={content.about} maxLength={PUBLICITY_LIMITS.about} onChange={(event) => set({ about: event.target.value })} /></label>
        <fieldset className="filter-group">
          <legend>Key facts <em>(from the facts you approved)</em></legend>
          {approvedClaims.length ? (
            <div className="toggle-chips">
              {approvedClaims.map((fact) => (
                <button key={fact} type="button" className={content.facts.includes(fact) ? "toggle-chip is-on" : "toggle-chip"} aria-pressed={content.facts.includes(fact)} onClick={() => toggleFact(fact)}>
                  {content.facts.includes(fact) ? <Icon name="check" size={13} strokeWidth={2.6} /> : null}{fact}
                </button>
              ))}
            </div>
          ) : (
            <p className="muted">No approved facts yet. Approve some on <Link className="text-link" href="/knowledge">Knowledge</Link> to list them here.</p>
          )}
        </fieldset>
        <div className="filter-row">
          <label className="field field-grow"><span>Founder&rsquo;s name</span><input value={content.founder.name} maxLength={PUBLICITY_LIMITS.name} onChange={(event) => set({ founder: { ...content.founder, name: event.target.value } })} /></label>
          <label className="field field-grow"><span>Role</span><input value={content.founder.role} maxLength={PUBLICITY_LIMITS.role} placeholder="e.g. Founder and designer" onChange={(event) => set({ founder: { ...content.founder, role: event.target.value } })} /></label>
        </div>
        <label className="field"><span>Founder&rsquo;s short bio <em>(optional)</em></span><textarea rows={3} value={content.founder.bio} maxLength={PUBLICITY_LIMITS.bio} onChange={(event) => set({ founder: { ...content.founder, bio: event.target.value } })} /></label>
        <div className="filter-row">
          <label className="field field-grow"><span>Press contact name</span><input value={content.contact.name} maxLength={PUBLICITY_LIMITS.name} onChange={(event) => set({ contact: { ...content.contact, name: event.target.value } })} /></label>
          <label className="field field-grow"><span>Press contact email</span><input type="email" value={content.contact.email} maxLength={254} onChange={(event) => set({ contact: { ...content.contact, email: event.target.value } })} /></label>
        </div>
        <fieldset className="filter-group">
          <legend>Links <em>(website, social profiles; up to {PUBLICITY_LIMITS.links})</em></legend>
          {links.map((link, index) => (
            <div key={index} className="filter-row">
              <label className="field"><span className="sr-only">Label</span><input value={link.label} maxLength={40} placeholder="e.g. LinkedIn" onChange={(event) => setLink(index, { label: event.target.value })} /></label>
              <label className="field field-grow"><span className="sr-only">Address</span><input value={link.url} maxLength={PUBLICITY_LIMITS.url} placeholder="https://" onChange={(event) => setLink(index, { url: event.target.value })} /></label>
            </div>
          ))}
        </fieldset>
        <div className="field">
          <span>Latest news</span>
          {content.release ? (
            <p className="media-kit-release"><strong>{content.release.headline}</strong> <button className="button button-small" type="button" onClick={() => set({ release: null })}>Remove</button></p>
          ) : (
            <p className="muted">None. Write a press release above, then press <strong>Put it on my media kit</strong>.</p>
          )}
        </div>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="tool-actions">
          <button className="button button-primary" type="button" onClick={save} disabled={!live || pending}>{pending ? "Saving…" : "Save"}</button>
          {state?.published ? (
            <button className="button" type="button" onClick={() => publish(false)} disabled={!live || pending}>Hide the page</button>
          ) : (
            <button className="button" type="button" onClick={() => publish(true)} disabled={!live || pending || missing.length > 0}>Publish the page</button>
          )}
          <span className="muted" role="status">{!live ? "Sign in to make your own." : message ?? (missing.length ? `To publish, add ${missing.join(", ")}.` : "")}</span>
        </div>
      </div>
    </section>
  );
}
