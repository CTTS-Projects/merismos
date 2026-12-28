"use client";

import { ActionButton } from "@/components/action-button";
import { useState, useTransition } from "react";
import { answerReply, setCampaignSending, stopAllOutreach } from "@/app/actions/outreach";
import { Icon } from "@/components/icon";
import { campaignAdvice } from "@/lib/outreach/checks";
import type { OutreachCampaign, ReplyKind, SortedReply } from "@/lib/outreach/types";

/** Campaigns that have started: their numbers, what to do next, and the replies. */

const STATUS_LABELS: Record<OutreachCampaign["status"], string> = { draft: "Draft", sending: "Sending", paused: "Paused", finished: "Finished", failed: "Didn't start" };

const KIND_LABELS: Record<ReplyKind, string> = {
  interested: "Interested",
  question: "Has a question",
  later: "Not now",
  not_interested: "Not interested",
  stop: "Asked to stop",
  out_of_office: "Out of office",
  wrong_person: "Wrong person",
  other: "Reply",
};

const KIND_ORDER: ReplyKind[] = ["interested", "question", "later", "wrong_person", "other", "not_interested", "stop", "out_of_office"];

const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(part / whole < 0.1 ? 1 : 0)}%` : "–");
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

function Confirm({ label, question, onYes, primary = false, disabled = false }: { label: string; question: string; onYes: () => Promise<string | null>; primary?: boolean; disabled?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (asking) {
    return (
      <div className="fix-confirm" role="group" aria-label="Confirm">
        <p>{question}</p>
        <div className="fix-confirm-actions">
          <button type="button" className="button button-primary button-small" disabled={pending} onClick={() => startTransition(async () => { const failed = await onYes(); setError(failed); setAsking(false); })}>{pending ? "Working…" : "Yes"}</button>
          <button type="button" className="button button-small" onClick={() => setAsking(false)} disabled={pending}>Cancel</button>
        </div>
      </div>
    );
  }
  return (
    <>
      <button type="button" className={primary ? "button button-primary button-small" : "button button-small"} onClick={() => setAsking(true)} disabled={disabled}>{label}</button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </>
  );
}

export function CampaignList({ campaigns, live, aiReady }: { campaigns: OutreachCampaign[]; live: boolean; aiReady: boolean }) {
  const [notice, setNotice] = useState<string | null>(null);
  const sending = campaigns.filter((campaign) => campaign.status === "sending").length;

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>Your campaigns</h2>
          <p>Numbers come from Instantly and refresh every couple of minutes.</p>
        </div>
        {sending ? (
          <div className="card-actions">
            <Confirm
              label="Pause all sending"
              question={`Pause all ${sending} campaign${sending === 1 ? "" : "s"}? No more emails go out until you resume.`}
              onYes={async () => {
                if (!live) {
                  setNotice("Example only: nothing was paused.");
                  return null;
                }
                const result = await stopAllOutreach();
                if (result.ok) setNotice(result.message);
                return result.ok ? null : result.error;
              }}
            />
          </div>
        ) : null}
      </div>
      {notice ? <p className="form-success card-notice" role="status"><Icon name="check" size={14} />{notice}</p> : null}
      <ul className="campaign-list">
        {campaigns.map((campaign) => <CampaignRow key={campaign.id} campaign={campaign} live={live} aiReady={aiReady} />)}
      </ul>
    </section>
  );
}

function CampaignRow({ campaign, live, aiReady }: { campaign: OutreachCampaign; live: boolean; aiReady: boolean }) {
  const [open, setOpen] = useState(false);
  const [replies, setReplies] = useState<SortedReply[]>(campaign.replies);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const stats = campaign.stats;
  const advice = stats && campaign.status !== "failed" ? campaignAdvice(stats) : null;
  const tone = campaign.status === "failed" || stats?.problem ? "status-strong" : campaign.status === "sending" ? "status-accent" : "status-neutral";

  async function checkReplies() {
    setOpen(true);
    if (!live) {
      setMessage({ ok: true, text: "Example replies. Sign in to read your own." });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch("/api/outreach/replies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId: campaign.id }) });
      const data = (await response.json()) as { replies?: SortedReply[]; added?: number; stopped?: number; agent?: { done: string[]; asked: number } | null; error?: string };
      if (!response.ok || !data.replies) throw new Error(data.error ?? "Reading replies failed.");
      setReplies([...data.replies].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)));
      const agentNote = data.agent ? [data.agent.done.length ? ` The agent answered ${data.agent.done.length} on its own.` : "", data.agent.asked ? ` ${data.agent.asked} waiting for you on the Agent page.` : ""].join("") : "";
      setMessage({ ok: true, text: data.added ? `${data.added} new repl${data.added === 1 ? "y" : "ies"} sorted.${data.stopped ? " Anyone who asked to stop won't be emailed again." : ""}${agentNote}` : "No new replies." });
    } catch (caught) {
      setMessage({ ok: false, text: caught instanceof Error ? caught.message : "Reading replies failed." });
    } finally {
      setLoading(false);
    }
  }

  const waiting = replies.filter((reply) => reply.draft && !reply.answered).length;

  return (
    <li className="campaign-item">
      <div className="campaign-top">
        <div className="campaign-name">
          <strong>{campaign.name}</strong>
          <small className="muted">
            {campaign.startedAt ? `Started ${day(campaign.startedAt)}` : `Made ${day(campaign.createdAt)}`}
            {campaign.senders.length ? ` · from ${campaign.senders.length} mailbox${campaign.senders.length === 1 ? "" : "es"}` : ""}
            {campaign.dailyLimit ? ` · up to ${campaign.dailyLimit} a day` : ""}
          </small>
        </div>
        <span className={`status-pill ${tone}`}>{stats?.problem ? "Needs attention" : STATUS_LABELS[campaign.status]}</span>
      </div>

      {campaign.status === "failed" ? <p className="muted">{campaign.error ?? "This campaign didn't start."}</p> : null}

      {stats ? (
        <dl className="campaign-stats">
          <div><dt>People</dt><dd>{stats.people || campaign.peopleCount}</dd></div>
          <div><dt>Emailed</dt><dd>{stats.contacted}</dd></div>
          <div><dt>Replied</dt><dd>{stats.replies}<small>{pct(stats.replies, stats.contacted)}</small></dd></div>
          <div><dt>Bounced</dt><dd>{stats.bounced}<small>{pct(stats.bounced, stats.contacted)}</small></dd></div>
          <div><dt>Asked to stop</dt><dd>{stats.unsubscribed}</dd></div>
          {campaign.meetings.length ? <div><dt>Meetings</dt><dd>{campaign.meetings.length}<small>{pct(campaign.meetings.length, stats.contacted)}</small></dd></div> : null}
        </dl>
      ) : campaign.status !== "failed" ? (
        <p className="muted">{campaign.peopleCount} people. Numbers will show once Instantly has them.</p>
      ) : null}

      {campaign.versions?.length ? <Versions versions={campaign.versions} /> : null}

      {campaign.meetings.length ? (
        <p className="campaign-meetings"><Icon name="calendar" size={15} />{campaign.meetings.slice(0, 3).map((meeting) => `${meeting.email} (${day(meeting.start)})`).join(", ")}{campaign.meetings.length > 3 ? ` and ${campaign.meetings.length - 3} more` : ""} booked a meeting.</p>
      ) : null}

      {advice ? <p className={`campaign-advice advice-${advice.tone}`}>{advice.tone === "act" ? <Icon name="alert" size={15} /> : advice.tone === "good" ? <Icon name="check" size={15} /> : <Icon name="clock" size={15} />}{advice.text}</p> : null}

      <div className="campaign-actions">
        {campaign.status === "sending" ? (
          <Confirm label="Pause" question={`Pause "${campaign.name}"? No more emails go out until you resume it.`} onYes={async () => {
            if (!live) { setMessage({ ok: true, text: "Example only: nothing was paused." }); return null; }
            const result = await setCampaignSending(campaign.id, false);
            if (result.ok) setMessage({ ok: true, text: result.message });
            return result.ok ? null : result.error;
          }} />
        ) : null}
        {campaign.status === "paused" ? (
          <Confirm primary label="Resume" question={`Start sending "${campaign.name}" again?`} onYes={async () => {
            if (!live) { setMessage({ ok: true, text: "Example only: nothing was changed." }); return null; }
            const result = await setCampaignSending(campaign.id, true);
            if (result.ok) setMessage({ ok: true, text: result.message });
            return result.ok ? null : result.error;
          }} />
        ) : null}
        {campaign.status !== "failed" ? (
          <ActionButton className="button button-small" onClick={() => void checkReplies()} busy={loading} busyLabel="Reading replies…">
            <Icon name="inbox" size={14} />{open ? "Check for new replies" : `Replies${replies.length ? ` (${replies.length})` : ""}`}
          </ActionButton>
        ) : null}
        {waiting ? <span className="reply-waiting">{waiting} waiting for an answer</span> : null}
      </div>

      {message ? <p className={message.ok ? "form-success" : "form-error"} role={message.ok ? "status" : "alert"}>{message.text}</p> : null}

      {open ? (
        replies.length ? (
          <ul className="reply-list">
            {[...replies].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)).map((reply) => (
              <Reply key={reply.id} reply={reply} campaignId={campaign.id} live={live} onAnswered={() => setReplies(replies.map((item) => (item.id === reply.id ? { ...item, answered: true } : item)))} />
            ))}
          </ul>
        ) : (
          <p className="muted">No replies yet.{aiReady ? "" : " Add an AI key to have replies sorted and answers suggested."}</p>
        )
      ) : null}
    </li>
  );
}

/** Version A against version B of the first email: sends and reply rate, with the leader marked once there's enough to judge. */
function Versions({ versions }: { versions: { version: string; sent: number; replies: number }[] }) {
  const rate = (item: { sent: number; replies: number }) => (item.sent ? item.replies / item.sent : 0);
  const judged = versions.every((item) => item.sent >= 50);
  const leader = judged ? [...versions].sort((a, b) => rate(b) - rate(a))[0] : null;
  return (
    <div className="version-stats">
      {versions.map((item) => (
        <span key={item.version} className={leader?.version === item.version ? "is-leader" : undefined}>
          <strong>Version {item.version}</strong> {item.sent} sent · {item.replies} replied ({pct(item.replies, item.sent)}){leader?.version === item.version ? " · ahead" : ""}
        </span>
      ))}
      <small className="muted">{judged ? "Instantly now sends more of the version that gets more replies." : "Too early to call: wait for 50 sends of each."}</small>
    </div>
  );
}

function Reply({ reply, campaignId, live, onAnswered }: { reply: SortedReply; campaignId: string; live: boolean; onAnswered: () => void }) {
  const [text, setText] = useState(reply.draft ?? "");
  const [writing, setWriting] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const hot = reply.kind === "interested" || reply.kind === "question";

  return (
    <li className={`reply-item${hot ? " is-hot" : ""}`}>
      <div className="reply-head">
        <span className={`reply-kind kind-${reply.kind}`}>{KIND_LABELS[reply.kind]}</span>
        <strong>{reply.from}</strong>
        <small className="muted">{day(reply.receivedAt)}</small>
      </div>
      {reply.summary ? <p className="reply-summary">{reply.summary}</p> : null}
      <details className="reply-text"><summary>What they wrote</summary><p>{reply.text}</p></details>
      {reply.kind === "stop" ? <p className="muted">Added to your do-not-email list. They won&rsquo;t be emailed again.</p> : null}
      {reply.answered || sent ? (
        <p className="draft-facts"><Icon name="check" size={14} />{sent ?? "Answered"}</p>
      ) : reply.draft || writing ? (
        <div className="reply-answer">
          <label className="field">
            <span>Your answer <em>(from {reply.mailbox})</em></span>
            <textarea rows={5} value={text} maxLength={5000} onChange={(event) => setText(event.target.value)} />
          </label>
          <Confirm primary label="Send this answer" question={`Send this answer to ${reply.from}?`} disabled={text.trim().length < 2} onYes={async () => {
            if (!live) { setSent("Example only: nothing was sent."); return null; }
            const result = await answerReply(campaignId, reply.id, text);
            if (result.ok) { setSent(result.message); onAnswered(); }
            return result.ok ? null : result.error;
          }} />
        </div>
      ) : reply.kind !== "stop" && reply.kind !== "out_of_office" ? (
        <button type="button" className="text-button" onClick={() => setWriting(true)}>Write an answer</button>
      ) : null}
    </li>
  );
}
