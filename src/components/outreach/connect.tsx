"use client";

import { useState, useTransition } from "react";
import { connectApollo, connectCalcom, connectInstantly, disconnectOutreachTool } from "@/app/actions/outreach";
import { Icon } from "@/components/icon";
import type { ToolState } from "@/lib/outreach/connection";
import type { Mailbox } from "@/lib/outreach/types";

/**
 * Connecting the workspace's own Instantly (to send) and Apollo (to find
 * people). Each business uses its own accounts and pays its own plans; the
 * key is checked, then stored encrypted.
 */

const TOOLS = {
  instantly: {
    title: "Send with Instantly",
    pitch: "Required to send campaigns. Instantly sends from your connected mailboxes and handles bounces and unsubscribes.",
    where: "In Instantly, go to Settings → Integrations → API Keys → Create API Key. Create a V2 key with the \"all:all\" scope.",
    setupUrl: "https://help.instantly.ai/en/articles/10432807-api-v2",
    connect: connectInstantly,
  },
  apollo: {
    title: "Find people with Apollo",
    pitch: "Optional. Connect Apollo to find people and look up work emails. If you already have a contact list, use Paste a list.",
    where: "In Apollo, go to Settings → Integrations → API Keys → Create new key. Enable People Search and Bulk People Enrichment.",
    setupUrl: "https://docs.apollo.io/docs/create-api-key",
    connect: connectApollo,
  },
  calcom: {
    title: "Count meetings with Cal.com",
    pitch: "Optional. See which people you emailed booked a meeting, per campaign. The agent stops chasing anyone who has booked.",
    where: "In Cal.com: Settings → Security → API keys → New. Read-only use: Merismos never changes your bookings.",
    connect: connectCalcom,
    setupUrl: null,
  },
} as const;

const NAMES = { instantly: "Instantly", apollo: "Apollo", calcom: "Cal.com" } as const;

export function ToolCard({ tool, state, live, mailboxes = [], error }: { tool: keyof typeof TOOLS; state: ToolState; live: boolean; mailboxes?: Mailbox[]; error?: string | null }) {
  const info = TOOLS[tool];
  const [key, setKey] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = mailboxes.filter((mailbox) => mailbox.ready).length;

  function connect() {
    startTransition(async () => {
      if (!live) {
        setMessage({ ok: true, text: "Example only: sign in to connect your own account." });
        return;
      }
      const result = await info.connect(key);
      setMessage(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
      if (result.ok) setKey("");
    });
  }

  function disconnect() {
    startTransition(async () => {
      if (!live) return;
      const result = await disconnectOutreachTool(tool);
      setMessage(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
    });
  }

  return (
    <section className="card tool-card">
      <div className="tool-card-head">
        <h2>{info.title}</h2>
        {state === "connected" ? <span className="status-pill status-accent">Connected</span> : state === "expired" ? <span className="status-pill status-strong">Reconnect</span> : null}
      </div>
      {state === "connected" ? (
        <>
          {tool === "instantly" ? (
            mailboxes.length ? (
              <>
                <p className="muted">{ready} of {mailboxes.length} mailbox{mailboxes.length === 1 ? "" : "es"} can send.</p>
                <ul className="mailbox-list">
                  {mailboxes.slice(0, 6).map((mailbox) => (
                    <li key={mailbox.email} className={mailbox.ready ? "" : "is-off"}>
                      <span>{mailbox.email}</span>
                      <small>{mailbox.problem ?? (mailbox.warmupScore !== null ? `Warm-up ${mailbox.warmupScore}` : "Ready")}</small>
                    </li>
                  ))}
                  {mailboxes.length > 6 ? <li className="muted">and {mailboxes.length - 6} more</li> : null}
                </ul>
              </>
            ) : (
              <p className="muted">No mailboxes yet. Add one in Instantly (Email accounts → Add new) and let it warm up for two weeks before sending.</p>
            )
          ) : tool === "apollo" ? (
            <p className="muted">Searching is free. Each email found uses one credit from your Apollo plan.</p>
          ) : (
            <p className="muted">Meetings booked by people you emailed show on each campaign. Checked every morning and afternoon.</p>
          )}
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <button type="button" className="button button-small" onClick={disconnect} disabled={pending}>Disconnect</button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">{state === "expired" ? "This key stopped working. Paste a new one." : info.pitch}</p>
          <div className="add-row key-row">
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={key}
              maxLength={400}
              placeholder={`Your ${NAMES[tool]} API key`}
              aria-label={`${NAMES[tool]} API key`}
              onChange={(event) => setKey(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); connect(); } }}
            />
            <button type="button" className="button button-primary button-small" onClick={connect} disabled={pending || (live && key.trim().length < 10)}>
              {pending ? "Checking…" : "Connect"}
            </button>
          </div>
          <p className="form-help">{info.where} {info.setupUrl ? <a className="text-link" href={info.setupUrl} target="_blank" rel="noreferrer">{NAMES[tool]} key guide<Icon name="external" size={12} /></a> : null}</p>
          <p className="form-help">Merismos encrypts the key and uses it for this business.</p>
        </>
      )}
      {message ? <p className={message.ok ? "form-success" : "form-error"} role={message.ok ? "status" : "alert"}>{message.ok ? <Icon name="check" size={14} /> : null}{message.text}</p> : null}
    </section>
  );
}
