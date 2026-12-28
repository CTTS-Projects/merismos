"use client";

import { ActionButton } from "@/components/action-button";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { EmptyState, StatusPill } from "@/components/primitives";
import type { DeliveryKind, ReportLabel, WeeklyReport } from "@/lib/research/types";
import { RunMetaLine } from "./shared";

const LABEL: Record<ReportLabel, { text: string; tone: "accent" | "neutral" | "strong" }> = {
  observed: { text: "Measured", tone: "neutral" },
  attributed: { text: "Platform says", tone: "neutral" },
  causal: { text: "Proven", tone: "strong" },
  suggestion: { text: "Idea", tone: "accent" },
};

const DELIVERY_NAME: Record<DeliveryKind, string> = { email: "Email", slack: "Slack", teams: "Teams", google_chat: "Google Chat" };

export function ReportsTool({ initial, destinations }: { initial: WeeklyReport | null; destinations: number }) {
  const [report, setReport] = useState<WeeklyReport | null>(initial);
  const [busy, setBusy] = useState<"build" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function build(send: boolean) {
    setBusy(send ? "send" : "build");
    setError(null);
    try {
      const response = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ send }) });
      const data = (await response.json()) as WeeklyReport & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Couldn't build the report.");
      setReport(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't build the report.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <section className="card tool-input">
        <div className="card-header"><div><h2>This week&rsquo;s summary</h2><p>Pulls together everything from steps 1 to 5 into one short page, with one thing to try next.</p></div></div>
        <div className="tool-body">
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <ActionButton className="button button-primary" onClick={() => void build(false)} busy={busy === "build"} busyLabel="Writing…" disabled={busy === "send"}>Write this week’s summary</ActionButton>
            <ActionButton className="button" onClick={() => void build(true)} busy={busy === "send"} busyLabel="Writing and sending…" disabled={busy === "build" || destinations === 0} title={destinations ? undefined : "Choose where to send it below first"}>
              <Icon name="send" size={15} />{destinations <= 1 ? "Write it and send it" : `Write it and send to all ${destinations} places`}
            </ActionButton>
            {destinations === 0 ? <span className="muted">Choose where to send it below: email, Slack, Teams or Google Chat.</span> : null}
          </div>
        </div>
      </section>

      {report ? (
        <section className="card report">
          <div className="card-header">
            <div><p className="eyebrow">Week of {report.weekOf}</p><h2>{report.headline}</h2></div>
            {report.slack ? <StatusPill label={report.slack.sent ? "Sent to Slack" : "Not sent"} tone={report.slack.sent ? "accent" : "neutral"} /> : null}
          </div>
          <div className="tool-body">
            {report.slack?.error ? <p className="form-error">{report.slack.error}</p> : null}
            {report.deliveries?.length ? (
              <div className="delivery-list">
                {report.deliveries.map((delivery, index) => <StatusPill key={index} label={`${delivery.sent ? "Sent" : "Not sent"}: ${DELIVERY_NAME[delivery.kind]}`} tone={delivery.sent ? "accent" : "neutral"} />)}
              </div>
            ) : null}
            {report.deliveries?.filter((delivery) => delivery.error).map((delivery, index) => <p key={index} className="form-error">{DELIVERY_NAME[delivery.kind]}: {delivery.error}</p>)}
            {report.deliveryNote ? <p className="muted">{report.deliveryNote}</p> : null}
            {report.sections.map((section) => (
              <div key={section.title} className="report-section">
                <h3>{section.title}</h3>
                <ul>
                  {section.items.map((item, index) => (
                    <li key={index}><StatusPill label={LABEL[item.label].text} tone={LABEL[item.label].tone} /><span>{item.text}</span></li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="report-next">
              <p className="eyebrow">Try this next</p>
              <strong>{report.nextTest.title}</strong>
              <p>{report.nextTest.why}</p>
            </div>
            <RunMetaLine meta={report} />
          </div>
        </section>
      ) : (
        <section className="card"><EmptyState icon="fileText" title="No summary yet" body="Do steps 1 to 5 first, then press the button above. Once Merismos is online it also arrives by itself every Monday." /></section>
      )}
    </>
  );
}
