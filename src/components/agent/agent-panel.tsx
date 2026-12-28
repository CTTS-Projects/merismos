"use client";

import { ActionButton } from "@/components/action-button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { approveTask, dismissTask, setAgentOn, setAgentRule } from "@/app/actions/agent";
import { Icon } from "@/components/icon";
import { CAPS, modeLabel, RULE_IDS, RULES, type AdChange, type Mode, type RuleGroup, type RuleId, type Rules, type RunSummary } from "@/lib/agent/rules";
import type { AgentTask } from "@/lib/data/agent";
import { ShowMore } from "@/components/show-more";

/**
 * The Agent page: whether it's on, what's waiting for a yes, what it will do
 * later, what it may do on its own, and what it has done.
 */

export type AgentPanelProps = {
  live: boolean;
  enabled: boolean;
  rules: Rules;
  lastRun: RunSummary | null;
  waiting: AgentTask[];
  upcoming: AgentTask[];
  recent: AgentTask[];
  connected: { outreach: boolean; ads: number };
};

function ago(iso: string | null): string {
  if (!iso) return "";
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

export function AgentPanel(props: AgentPanelProps) {
  const { live } = props;
  const router = useRouter();
  const [enabled, setEnabled] = useState(props.enabled);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const lastRun = props.lastRun;
  const nothingConnected = !props.connected.outreach && props.connected.ads === 0;

  async function runNow() {
    setNotice(null);
    if (!live) {
      setNotice({ ok: true, text: "Example only: sign in to run your own agent." });
      return;
    }
    setRunning(true);
    try {
      const response = await fetch("/api/agent/run", { method: "POST" });
      const data = (await response.json()) as { summary?: RunSummary; error?: string };
      if (!response.ok || !data.summary) throw new Error(data.error ?? "The agent couldn't run.");
      const { done, asked, problems } = data.summary;
      const parts = [done.length ? `did ${done.length} thing${done.length === 1 ? "" : "s"} on its own` : "", asked.length ? `${asked.length} new for you to look at` : "", problems.length ? `couldn't do ${problems.length}: ${problems[0]}` : ""].filter(Boolean);
      setNotice({ ok: problems.length === 0, text: parts.length ? `Finished: ${parts.join("; ")}.` : "Finished. Nothing new needed doing." });
      router.refresh();
    } catch (caught) {
      setNotice({ ok: false, text: caught instanceof Error ? caught.message : "The agent couldn't run." });
    } finally {
      setRunning(false);
    }
  }

  function turn(on: boolean) {
    startTransition(async () => {
      if (!live) {
        setEnabled(on);
        setNotice({ ok: true, text: "Example only: nothing was changed." });
        return;
      }
      const result = await setAgentOn(on);
      if (result.ok) setEnabled(on);
      setNotice(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
    });
  }

  return (
    <>
      <section className={`card agent-status${enabled ? "" : " is-stopped"}`}>
        <div className="agent-status-main">
          <span className={`status-pill ${enabled ? "status-accent" : "status-strong"}`}>{enabled ? "On" : "Stopped"}</span>
          <div>
            <strong>{enabled ? (lastRun ? `Last ran ${ago(lastRun.at)}` : "Hasn't run yet") : "The agent is stopped"}</strong>
            <p className="muted" suppressHydrationWarning>
              {enabled
                ? `${lastRun ? `${lastRun.done.length} done on its own, ${lastRun.waiting} waiting for you. ` : ""}It runs every morning and afternoon.`
                : "It won't read replies, send anything or change your ads until you turn it on. Campaigns keep sending in Instantly; pause them on Outreach if you want everything to stop."}
            </p>
            {lastRun?.problems.length ? <p className="form-error agent-problems">{lastRun.problems.slice(0, 3).join(" · ")}</p> : null}
          </div>
        </div>
        <div className="agent-status-actions">
          {enabled ? (
            <>
              <ActionButton className="button button-primary" onClick={() => void runNow()} busy={running} busyLabel="Running… (up to a minute)" disabled={pending}>
                <Icon name="refresh" size={15} />Run now
              </ActionButton>
              <ActionButton className="button" onClick={() => turn(false)} busy={pending} busyLabel="Stopping…" disabled={running}><Icon name="pause" size={15} />Stop the agent</ActionButton>
            </>
          ) : (
            <ActionButton className="button button-primary" onClick={() => turn(true)} busy={pending} busyLabel="Turning on…"><Icon name="play" size={15} />Turn it on</ActionButton>
          )}
        </div>
        {notice ? <p className={notice.ok ? "form-success" : "form-error"} role={notice.ok ? "status" : "alert"}>{notice.text}</p> : null}
        {nothingConnected && live ? <p className="muted agent-hint">Nothing to work on yet. Connect an ad account on <Link href="/ads">Ads</Link>, or Instantly on <Link href="/outreach">Outreach</Link>.</p> : null}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2>Waiting for you{props.waiting.length ? ` (${props.waiting.length})` : ""}</h2>
            <p>Say yes and it&rsquo;s done straight away. Say no and the agent leaves it alone for a week.</p>
          </div>
        </div>
        {props.waiting.length ? (
          <ul className="task-list">
            {props.waiting.map((task) => <TaskItem key={task.id} task={task} live={live} />)}
          </ul>
        ) : (
          <p className="muted">Nothing needs you right now.</p>
        )}
      </section>

      <ShowMore hint={`${props.upcoming.length ? "Coming up, w" : "W"}hat it may do on its own, and what it did lately`}>
      {props.upcoming.length ? (
        <section className="card">
          <div className="card-header">
            <div>
              <h2>Coming up</h2>
              <p>People who said &ldquo;not now&rdquo;. On the day, the agent writes the follow-up{props.rules.follow_up_later === "auto" ? " and sends it" : " and asks you first"}.</p>
            </div>
          </div>
          <ul className="upcoming-list">
            {props.upcoming.map((task) => <Upcoming key={task.id} task={task} live={live} />)}
          </ul>
        </section>
      ) : null}

      <RulesCard live={live} rules={props.rules} />

      <section className="card">
        <div className="card-header">
          <div>
            <h2>Done lately</h2>
            <p>Everything the agent did or you decided, newest first. It&rsquo;s also in the audit log.</p>
          </div>
        </div>
        {props.recent.length ? (
          <ul className="done-list">
            {props.recent.map((task) => (
              <li key={task.id} className={`done-item is-${task.status}`}>
                <Icon name={task.status === "done" ? "checkCircle" : task.status === "failed" ? "alert" : "x"} size={16} />
                <span>
                  <strong>{task.title}</strong>
                  <small className="muted">{[task.result, task.auto && !/on its own/i.test(task.result ?? "") ? "on its own" : null].filter(Boolean).join(" · ")}</small>
                </span>
                <small className="muted" suppressHydrationWarning>{ago(task.decidedAt ?? task.createdAt)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing yet.</p>
        )}
      </section>
      </ShowMore>
    </>
  );
}

/** One thing waiting for a yes or no, with the action it would take. */
function TaskItem({ task, live }: { task: AgentTask; live: boolean }) {
  const router = useRouter();
  const detail = task.detail as { from?: string; mailbox?: string; campaignName?: string; said?: string; draft?: string; platform?: string; change?: AdChange; currency?: string };
  const [text, setText] = useState(detail.draft ?? "");
  const [asking, setAsking] = useState(false);
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const isReply = task.kind === "answer" || task.kind === "follow_up";
  const change = detail.change;

  const yesLabel = isReply
    ? "Send"
    : task.kind === "pause_campaign" || task.kind === "ads_pause"
      ? "Pause it"
      : task.kind === "ads_scale" && change?.type === "budget"
        ? `Raise to ${change.to}${detail.currency ? ` ${detail.currency}` : ""} a day`
        : task.kind === "ads_resume"
          ? "Turn it back on"
          : "Mark as done";
  const after: Record<string, string> = {
    pause_campaign: " No more emails go out until you resume it.",
    ads_pause: " It stops spending straight away.",
    ads_scale: " The platform may take a few days to settle.",
    ads_resume: " It starts spending again.",
  };
  const question = isReply ? `Send this to ${detail.from} from ${detail.mailbox}?` : task.kind === "ads_revise" ? "Mark this as done?" : `${task.title}?${after[task.kind] ?? ""}`;

  function decide(yes: boolean) {
    startTransition(async () => {
      if (!live) {
        setOutcome({ ok: true, text: "Example only: nothing was changed." });
        setAsking(false);
        return;
      }
      const result = yes ? await approveTask(task.id, isReply ? text : undefined) : await dismissTask(task.id);
      setAsking(false);
      setOutcome(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
      if (result.ok) router.refresh();
    });
  }

  return (
    <li className={`task-item area-${task.area}`}>
      <div className="task-head">
        <span className="task-tag">{task.area === "ads" ? "Ads" : "Outreach"}</span>
        <strong>{task.title}</strong>
        <small className="muted" suppressHydrationWarning>{ago(task.dueAt ?? task.createdAt)}</small>
      </div>
      {task.reason ? <p className="task-reason">{task.reason}</p> : null}
      {detail.campaignName && isReply ? <p className="muted task-meta">From the campaign &ldquo;{detail.campaignName}&rdquo;{detail.mailbox ? `, to ${detail.mailbox}` : ""}.</p> : null}
      {task.result ? <p className="draft-warning"><Icon name="alert" size={14} />{task.result}</p> : null}
      {isReply && detail.said ? <details className="reply-text"><summary>What they wrote</summary><p>{detail.said}</p></details> : null}
      {outcome?.ok ? (
        <p className="form-success" role="status"><Icon name="check" size={14} />{outcome.text}</p>
      ) : (
        <>
          {isReply ? (
            <label className="field">
              <span>{task.kind === "follow_up" ? "The follow-up" : "Your answer"} <em>(edit it before sending)</em></span>
              <textarea rows={6} value={text} maxLength={5000} placeholder={task.kind === "follow_up" ? "Write the follow-up here." : undefined} onChange={(event) => setText(event.target.value)} />
            </label>
          ) : null}
          {asking ? (
            <div className="fix-confirm" role="group" aria-label="Confirm">
              <p>{question}</p>
              <div className="fix-confirm-actions">
                <button type="button" className="button button-primary button-small" onClick={() => decide(true)} disabled={pending}>{pending ? "Working…" : "Yes"}</button>
                <button type="button" className="button button-small" onClick={() => setAsking(false)} disabled={pending}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="task-actions">
              {task.kind === "ads_revise" ? <Link className="button button-primary button-small" href={`/ads?tab=${detail.platform ?? "meta"}`}><Icon name="pen" size={14} />Write new ads</Link> : null}
              <button type="button" className={task.kind === "ads_revise" ? "button button-small" : "button button-primary button-small"} onClick={() => setAsking(true)} disabled={pending || (isReply && text.trim().length < 2)}>{yesLabel}</button>
              <button type="button" className="text-button" onClick={() => decide(false)} disabled={pending}>No, dismiss</button>
            </div>
          )}
          {outcome && !outcome.ok ? <p className="form-error" role="alert">{outcome.text}</p> : null}
        </>
      )}
    </li>
  );
}

function Upcoming({ task, live }: { task: AgentTask; live: boolean }) {
  const router = useRouter();
  const [gone, setGone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <li className="upcoming-item">
      <span className="upcoming-date">{day(task.dueAt)}</span>
      <span>
        <strong>{task.title.replace(/ on \d{1,2} \w{3}$/, "")}</strong>
        <small className="muted">{task.reason}</small>
      </span>
      {gone ? (
        <small className="muted">{gone}</small>
      ) : (
        <button type="button" className="text-button" disabled={pending} onClick={() => startTransition(async () => {
          if (!live) {
            setGone("Example only.");
            return;
          }
          const result = await dismissTask(task.id);
          setGone(result.ok ? "Cancelled." : result.error);
          if (result.ok) router.refresh();
        })}>Don&rsquo;t follow up</button>
      )}
    </li>
  );
}

function RulesCard({ live, rules }: { live: boolean; rules: Rules }) {
  const [current, setCurrent] = useState(rules);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function choose(id: RuleId, mode: Mode) {
    const before = current[id];
    setCurrent({ ...current, [id]: mode });
    setError(null);
    if (!live) return;
    startTransition(async () => {
      const result = await setAgentRule(id, mode);
      if (!result.ok) {
        setCurrent((now) => ({ ...now, [id]: before }));
        setError(result.error);
      }
    });
  }

  const group = (area: RuleGroup, title: string) => (
    <div className="rule-group">
      <h3>{title}</h3>
      <ul className="rule-list">
        {RULE_IDS.filter((id) => RULES[id].area === area).map((id) => (
          <li key={id} className="rule-row">
            <span>
              <strong>{RULES[id].label}</strong>
              <small className="muted">{RULES[id].detail}</small>
            </span>
            <div className="mode-picker" role="radiogroup" aria-label={RULES[id].label}>
              {RULES[id].modes.map((mode) => (
                <label key={mode} className={current[id] === mode ? `is-on mode-${mode}` : undefined}>
                  <input type="radio" name={id} value={mode} checked={current[id] === mode} onChange={() => choose(id, mode)} />
                  {modeLabel(id, mode)}
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>What it may do on its own</h2>
          <p>&ldquo;Ask me&rdquo; puts it in Waiting for you. &ldquo;On its own&rdquo; does it and tells you after. Changes save straight away.</p>
        </div>
      </div>
      {group("outreach", "Outreach")}
      {group("ads", "Ads")}
      {group("notes", "Keeping you posted")}
      <p className="muted rule-limits">
        Limits it always keeps: at most {CAPS.autoAnswersPerDay} emails a day on its own, {CAPS.adPausesPerDay} ad pauses and {CAPS.adRaisesPerDay} budget raises a day, never more than 20% at once or more often than every {CAPS.raiseCooldownDays} days per campaign. It never emails anyone who asked to stop, and stops chasing anyone who books a meeting.
      </p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </section>
  );
}
