"use client";

import { ActionButton } from "@/components/action-button";
import { PendingButton } from "@/components/pending-button";
import { useActionState, useState, useTransition } from "react";
import { addReportChannel, removeReportChannel, sendTestMessage, type ChannelFormState } from "@/app/actions/report-channels";
import { Icon, type IconName } from "@/components/icon";
import type { ReportChannel } from "@/lib/data/report-channels";
import { DB_UPDATE_NEEDED } from "@/lib/db-update";
import type { DeliveryKind } from "@/lib/research/types";

const KINDS: { kind: DeliveryKind; name: string; icon: IconName; field: string; placeholder: string; how: string }[] = [
  {
    kind: "email",
    name: "Email",
    icon: "mail",
    field: "Email addresses",
    placeholder: "you@company.com, partner@company.com",
    how: "Separate several addresses with commas.",
  },
  {
    kind: "slack",
    name: "Slack",
    icon: "message",
    field: "Slack webhook link",
    placeholder: "https://hooks.slack.com/services/…",
    how: "api.slack.com/apps → Create New App → From scratch → Incoming Webhooks → On → Add New Webhook → pick a channel → copy the link.",
  },
  {
    kind: "teams",
    name: "Microsoft Teams",
    icon: "users",
    field: "Teams Workflows link",
    placeholder: "https://…logic.azure.com/workflows/… or …powerplatform.com/…",
    how: "In the Teams channel: ⋯ → Workflows → search “webhook” → “Send webhook alerts to a channel” → choose the team and channel → copy the link.",
  },
  {
    kind: "google_chat",
    name: "Google Chat",
    icon: "message",
    field: "Google Chat webhook link",
    placeholder: "https://chat.googleapis.com/v1/spaces/…",
    how: "In Google Chat in a browser: open the space → click its name → Apps & integrations → Add webhooks → name it → copy the link. Needs paid Google Workspace.",
  },
];

const NAME: Record<DeliveryKind, string> = { email: "Email", slack: "Slack", teams: "Microsoft Teams", google_chat: "Google Chat" };

export function ReportChannels({ channels, setupNeeded, live, emailReady }: { channels: ReportChannel[]; setupNeeded: boolean; live: boolean; emailReady: boolean }) {
  const [kind, setKind] = useState<DeliveryKind>("email");
  const [state, action, pending] = useActionState<ChannelFormState, FormData>(addReportChannel, {});
  const chosen = KINDS.find((item) => item.kind === kind) ?? KINDS[0];
  const disabled = !live || setupNeeded;

  return (
    <section className="card channels-card" id="report-channels">
      <div className="card-header">
        <div>
          <h2>Where it&rsquo;s sent</h2>
          <p>Every Monday at 8:00 (UTC), and whenever you press the send button above.</p>
        </div>
      </div>
      <div className="tool-body">
        {!live ? <p className="inline-notice">Sign in to choose where your summary goes.</p> : null}
        {setupNeeded ? <p className="inline-notice">{DB_UPDATE_NEEDED}</p> : null}

        {channels.length ? (
          <ul className="channel-list">
            {channels.map((channel) => <ChannelRow key={channel.id} channel={channel} emailReady={emailReady} />)}
          </ul>
        ) : live && !setupNeeded ? (
          <p className="muted">Nowhere yet. Add an email address, or a Slack, Teams or Google Chat channel.</p>
        ) : null}

        <form action={action} className="channel-form" key={state.resetKey}>
          <div className="channel-kinds" role="radiogroup" aria-label="Send it to">
            {KINDS.map((item) => (
              <label key={item.kind} className={item.kind === kind ? "is-on" : undefined}>
                <input type="radio" name="kind" value={item.kind} checked={item.kind === kind} onChange={() => setKind(item.kind)} disabled={disabled} />
                <Icon name={item.icon} size={15} />{item.name}
              </label>
            ))}
          </div>
          <label className="field">
            <span>{chosen.field}</span>
            <input name="target" type={kind === "email" ? "text" : "url"} placeholder={chosen.placeholder} autoComplete="off" required disabled={disabled} />
          </label>
          <p className="muted channel-how">{chosen.how}</p>
          {kind === "email" && !emailReady ? <p className="muted channel-how">Email sending isn&rsquo;t switched on yet: add <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> (docs/07, section 8). You can add addresses now.</p> : null}
          {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
          {state.message ? <p className="form-success" role="status">{state.message}</p> : null}
          <div className="tool-actions">
            <button className="button button-primary" type="submit" disabled={disabled || pending}><Icon name="plus" size={15} />{pending ? "Adding…" : `Add ${chosen.name}`}</button>
          </div>
        </form>
      </div>
    </section>
  );
}

function ChannelRow({ channel, emailReady }: { channel: ReportChannel; emailReady: boolean }) {
  const [testing, startTest] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const icon = KINDS.find((item) => item.kind === channel.kind)?.icon ?? "send";
  const waiting = channel.kind === "email" && !emailReady;

  return (
    <li className="channel-row">
      <span className="icon-tile"><Icon name={icon} size={16} /></span>
      <div className="channel-copy">
        <strong>{NAME[channel.kind]}</strong>
        <small>{channel.label}</small>
        {waiting ? <small>Waiting for email to be switched on.</small> : null}
        {result ? <small className={result.ok ? "channel-ok" : "channel-error"} role="status">{result.message}</small> : null}
      </div>
      <div className="channel-actions">
        <ActionButton className="button" busy={testing} busyLabel="Sending…" disabled={waiting} onClick={() => startTest(async () => {
          setResult(null);
          try {
            setResult(await sendTestMessage(channel.id));
          } catch {
            setResult({ ok: false, message: "Couldn't send the test. Try again." });
          }
        })}>
          <Icon name="send" size={14} />Send a test
        </ActionButton>
        <form action={removeReportChannel}>
          <input type="hidden" name="id" value={channel.id} />
          <PendingButton className="button" aria-label={`Remove ${NAME[channel.kind]}`} pendingLabel="Removing…" disabled={testing}><Icon name="trash" size={14} />Remove</PendingButton>
        </form>
      </div>
    </li>
  );
}
