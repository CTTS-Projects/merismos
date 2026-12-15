"use client";

import { useState, useTransition } from "react";
import { makeSiteKey, removeSiteKey, saveConversions, sendTestEvent, type ConversionsResult } from "@/app/actions/conversions";
import { Icon } from "@/components/icon";
import { CopyButton } from "@/components/research/shared";

export type ConversionsView = {
  metaPixel: string;
  metaTokenHint: string | null;
  tiktokPixel: string;
  tiktokTokenHint: string | null;
  siteKeyHint: string | null;
  sendPageLeads: boolean;
};

export type EventRow = { id: string; createdAt: string; name: string; source: string; value: number | null; currency: string | null; sent: Record<string, string> };

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const SOURCES: Record<string, string> = { page: "Landing page", site: "Your website", test: "Test" };

function Result({ result }: { result: ConversionsResult | null }) {
  if (!result) return null;
  return <p className={result.ok ? "form-success" : "form-error"} role={result.ok ? "status" : "alert"}>{result.ok ? result.message : result.error}</p>;
}

function statusWord(value: string | undefined): string {
  if (!value || value === "off") return "–";
  if (value === "sent") return "Sent";
  if (value === "already sent") return "Already sent";
  return "Refused";
}

function Status({ value }: { value: string | undefined }) {
  const word = statusWord(value);
  return word === "Refused" ? <span className="event-refused"><strong>Refused</strong><small>{value}</small></span> : <>{word}</>;
}

export function ConversionsCard({ initial, events, appUrl, ready }: { initial: ConversionsView; events: EventRow[]; appUrl: string; ready: boolean }) {
  const [metaPixel, setMetaPixel] = useState(initial.metaPixel);
  const [metaToken, setMetaToken] = useState("");
  const [clearMeta, setClearMeta] = useState(false);
  const [tiktokPixel, setTiktokPixel] = useState(initial.tiktokPixel);
  const [tiktokToken, setTiktokToken] = useState("");
  const [clearTiktok, setClearTiktok] = useState(false);
  const [sendPageLeads, setSendPageLeads] = useState(initial.sendPageLeads);
  const [metaCode, setMetaCode] = useState("");
  const [tiktokCode, setTiktokCode] = useState("");
  const [saved, setSaved] = useState<ConversionsResult | null>(null);
  const [tested, setTested] = useState<ConversionsResult | null>(null);
  const [keyResult, setKeyResult] = useState<ConversionsResult | null>(null);
  const [pending, start] = useTransition();

  function save() {
    setSaved(null);
    start(async () => {
      const result = await saveConversions({ metaPixel, metaToken, clearMetaToken: clearMeta, tiktokPixel, tiktokToken, clearTiktokToken: clearTiktok, sendPageLeads });
      setSaved(result);
      if (result.ok) {
        setMetaToken("");
        setTiktokToken("");
        setClearMeta(false);
        setClearTiktok(false);
      }
    });
  }

  function test(platform: "meta" | "tiktok") {
    setTested(null);
    start(async () => setTested(await sendTestEvent(platform, platform === "meta" ? metaCode : tiktokCode)));
  }

  const newKey = keyResult?.ok ? keyResult.key : undefined;
  const example = `curl -X POST ${appUrl}/api/events \\
  -H "Authorization: Bearer ${newKey ?? "msk_your_site_key"}" \\
  -H "Content-Type: application/json" \\
  -d '{"event":"Purchase","email":"customer@example.com","value":49,"currency":"USD","event_id":"order-1042"}'`;

  return (
    <section className="card conversions">
      <div className="card-header">
        <div>
          <h2>Send leads and sales to your ad platforms from the server</h2>
          <p>Ad blockers and browsers stop many pixels from counting. When Merismos also sends each lead and sale from the server, Meta and TikTok count more of them, and their ads learn who buys. Email and phone are scrambled (hashed) before they leave.</p>
        </div>
      </div>
      {!ready ? <p className="form-error conversions-note" role="alert">The database needs updating first: migration 0012 runs on the next deploy.</p> : null}

      <div className="conversions-grid">
        <div className="conversions-platform">
          <h3>Facebook &amp; Instagram (Meta)</h3>
          <label className="field"><span>Pixel ID</span><input value={metaPixel} onChange={(event) => setMetaPixel(event.target.value.trim())} placeholder="123456789012345" inputMode="numeric" /></label>
          <label className="field">
            <span>Conversions API access token</span>
            <input type="password" autoComplete="off" value={metaToken} onChange={(event) => setMetaToken(event.target.value)} placeholder={initial.metaTokenHint && !clearMeta ? `Saved: ends in ${initial.metaTokenHint}` : "Paste the token"} />
          </label>
          <small className="muted">In Events Manager: your pixel → Settings → Conversions API → Generate access token.</small>
          {initial.metaTokenHint ? <label className="check-field"><input type="checkbox" checked={clearMeta} onChange={(event) => setClearMeta(event.target.checked)} />Remove the saved token</label> : null}
        </div>
        <div className="conversions-platform">
          <h3>TikTok</h3>
          <label className="field"><span>Pixel code</span><input value={tiktokPixel} onChange={(event) => setTiktokPixel(event.target.value.trim().toUpperCase())} placeholder="C1A2B3C4D5E6F7G8H9I0" /></label>
          <label className="field">
            <span>Events API access token</span>
            <input type="password" autoComplete="off" value={tiktokToken} onChange={(event) => setTiktokToken(event.target.value)} placeholder={initial.tiktokTokenHint && !clearTiktok ? `Saved: ends in ${initial.tiktokTokenHint}` : "Paste the token"} />
          </label>
          <small className="muted">In TikTok Events Manager: your pixel → Settings → Events API → Generate access token.</small>
          {initial.tiktokTokenHint ? <label className="check-field"><input type="checkbox" checked={clearTiktok} onChange={(event) => setClearTiktok(event.target.checked)} />Remove the saved token</label> : null}
        </div>
      </div>
      <div className="tool-body">
        <label className="check-field"><input type="checkbox" checked={sendPageLeads} onChange={(event) => setSendPageLeads(event.target.checked)} />Send every lead from my landing pages</label>
        <Result result={saved} />
        <div><button className="button button-primary" type="button" disabled={pending || !ready} onClick={save}>{pending ? "Saving…" : "Save"}</button></div>
      </div>

      <div className="conversions-section">
        <h3>Check it works</h3>
        <p className="muted">Open Test events in Events Manager (Meta) or TikTok Events Manager, copy the test code, and send a made-up lead. It shows there within a minute and isn&rsquo;t counted as a real lead.</p>
        <div className="conversions-tests">
          <label className="field"><span>Meta test code</span><input value={metaCode} onChange={(event) => setMetaCode(event.target.value.trim())} placeholder="TEST12345" /></label>
          <button className="button" type="button" disabled={pending || !initial.metaTokenHint || !metaCode} onClick={() => test("meta")}>Send a test to Meta</button>
          <label className="field"><span>TikTok test code</span><input value={tiktokCode} onChange={(event) => setTiktokCode(event.target.value.trim())} placeholder="TEST12345" /></label>
          <button className="button" type="button" disabled={pending || !initial.tiktokTokenHint || !tiktokCode} onClick={() => test("tiktok")}>Send a test to TikTok</button>
        </div>
        <Result result={tested} />
      </div>

      <div className="conversions-section">
        <h3>Sales and sign-ups from your own website</h3>
        <p className="muted">Your website, shop or a tool like Zapier can tell Merismos about each sale or sign-up, and Merismos sends it on. This needs a site key. Keep it secret: use it from a server or Zapier, never inside a web page.</p>
        {initial.siteKeyHint && !newKey ? <p>A key ending in <strong>{initial.siteKeyHint}</strong> is in use.</p> : null}
        {newKey ? (
          <div className="site-key">
            <code>{newKey}</code>
            <CopyButton text={newKey} label="Copy key" />
          </div>
        ) : null}
        <Result result={keyResult} />
        <div className="tool-actions">
          <button className="button" type="button" disabled={pending || !ready} onClick={() => start(async () => setKeyResult(await makeSiteKey()))}><Icon name="lock" size={15} />{initial.siteKeyHint || newKey ? "Make a new key" : "Make a site key"}</button>
          {initial.siteKeyHint && !newKey ? <button className="button" type="button" disabled={pending} onClick={() => start(async () => setKeyResult(await removeSiteKey()))}>Stop the key</button> : null}
        </div>
        <details className="aifix-facts">
          <summary>For your developer: how to send an event</summary>
          <pre className="code-block">{example}</pre>
          <p className="muted">Events: Lead, Purchase, CompleteRegistration, Contact, Schedule. Add <code>phone</code>, <code>ip</code>, <code>user_agent</code>, <code>url</code>, <code>fbclid</code> or <code>fbc</code>/<code>fbp</code> and <code>ttclid</code> when you have them: the more you send, the more the platforms can match. Use the same <code>event_id</code> as your browser pixel so each sale counts once.</p>
        </details>
      </div>

      <div className="conversions-section conversions-log">
        <h3>Recent events</h3>
        {events.length === 0 ? <p className="muted">Nothing sent yet.</p> : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>When</th><th>Event</th><th>From</th><th>Value</th><th>Meta</th><th>TikTok</th></tr></thead>
              <tbody>
                {events.map((row) => (
                  <tr key={row.id}>
                    <td>{date.format(new Date(row.createdAt))}</td>
                    <td className="table-primary">{row.name}</td>
                    <td>{SOURCES[row.source] ?? row.source}</td>
                    <td>{row.value != null && row.currency ? `${row.value} ${row.currency}` : "–"}</td>
                    <td><Status value={row.sent.meta} /></td>
                    <td><Status value={row.sent.tiktok} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
