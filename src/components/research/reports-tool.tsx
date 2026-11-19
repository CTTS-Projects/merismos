"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { EmptyState, StatusPill } from "@/components/primitives";
import type { ReportLabel, WeeklyReport } from "@/lib/research/types";
import { RunMetaLine } from "./shared";

const LABEL: Record<ReportLabel, { text: string; tone: "accent" | "neutral" | "strong" }> = {
  observed: { text: "Observed", tone: "neutral" },
  attributed: { text: "Attributed", tone: "neutral" },
  causal: { text: "Causal", tone: "strong" },
  suggestion: { text: "Suggestion", tone: "accent" },
};

export function ReportsTool({ initial, slackReady }: { initial: WeeklyReport | null; slackReady: boolean }) {
  const [report, setReport] = useState<WeeklyReport | null>(initial);
  const [busy, setBusy] = useState<"build" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function build(sendToSlack: boolean) {
    setBusy(sendToSlack ? "send" : "build");
    setError(null);
    try {
      const response = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sendToSlack }) });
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
        <div className="card-header"><div><h2>This week&rsquo;s report</h2><p>Built from your newest research runs. Every line says whether it&rsquo;s observed, attributed or causal, so a correlation is never presented as a result.</p></div></div>
        <div className="tool-body">
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="tool-actions">
            <button className="button button-primary" type="button" onClick={() => void build(false)} disabled={busy !== null}>{busy === "build" ? "Building…" : "Build the report"}</button>
            <button className="button" type="button" onClick={() => void build(true)} disabled={busy !== null || !slackReady} title={slackReady ? undefined : "Add SLACK_WEBHOOK_URL first"}>
              <Icon name="send" size={15} />{busy === "send" ? "Sending…" : "Build and send to Slack"}
            </button>
            {!slackReady ? <span className="muted">Add <code>SLACK_WEBHOOK_URL</code> to post to Slack.</span> : null}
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
              <p className="eyebrow">Next test</p>
              <strong>{report.nextTest.title}</strong>
              <p>{report.nextTest.why}</p>
            </div>
            <RunMetaLine meta={report} />
          </div>
        </section>
      ) : (
        <section className="card"><EmptyState icon="fileText" title="No report yet" body="Run some research first (customers, competitors, AI visibility or tracking), then build the report. The automatic Monday send arrives with background jobs in Phase 3." /></section>
      )}
    </>
  );
}
