import type { DeliveryKind, ReportLabel, WeeklyReport } from "../research/types.ts";

/**
 * Checks the link or addresses someone pastes for a summary destination, and
 * turns a weekly summary into each destination's message format. Pure, so it
 * can be tested without sending anything.
 */

export type ReportContent = Pick<WeeklyReport, "headline" | "sections" | "nextTest" | "weekOf">;

export const CHANNEL_NAMES: Record<DeliveryKind, string> = {
  email: "Email",
  slack: "Slack",
  teams: "Microsoft Teams",
  google_chat: "Google Chat",
};

const LABELS: Record<ReportLabel, string> = { observed: "measured", attributed: "platform says", causal: "proven", suggestion: "idea" };

export type Target = { ok: true; label: string; recipients?: string[]; secret?: string } | { ok: false; error: string };

const EMAIL = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]{2,}$/;

export function parseTarget(kind: DeliveryKind, raw: string): Target {
  const value = raw.trim();
  if (kind === "email") {
    const list = [...new Set(value.split(/[\s,;]+/).map((entry) => entry.trim().toLowerCase()).filter(Boolean))];
    if (list.length === 0) return { ok: false, error: "Add at least one email address." };
    const bad = list.find((entry) => entry.length > 320 || !EMAIL.test(entry));
    if (bad) return { ok: false, error: `“${bad.slice(0, 60)}” isn't an email address.` };
    if (list.length > 10) return { ok: false, error: "Add up to 10 addresses at a time." };
    return { ok: true, label: list.join(", "), recipients: list };
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: "Paste the whole link, starting with https://" };
  }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return { ok: false, error: "The link must start with https://" };
  const host = url.hostname.toLowerCase();

  if (kind === "slack") {
    if (host !== "hooks.slack.com" || !url.pathname.startsWith("/services/")) return { ok: false, error: "That isn't a Slack webhook link. Those start with https://hooks.slack.com/services/" };
    return { ok: true, label: `Slack channel (link ending ${url.pathname.slice(-4)})`, secret: url.toString() };
  }
  if (kind === "google_chat") {
    if (host !== "chat.googleapis.com" || !url.pathname.startsWith("/v1/spaces/") || !url.searchParams.get("key") || !url.searchParams.get("token")) {
      return { ok: false, error: "That isn't a Google Chat webhook link. Those start with https://chat.googleapis.com/v1/spaces/" };
    }
    return { ok: true, label: `Google Chat space ${url.pathname.split("/")[3]?.slice(0, 6) ?? ""}…`, secret: url.toString() };
  }
  // Teams links come from its Workflows app (Power Automate).
  if (!(host.endsWith(".logic.azure.com") || host.endsWith(".powerplatform.com") || host.endsWith(".powerautomate.com"))) {
    return { ok: false, error: "That isn't a Teams Workflows link. In the channel use ⋯ → Workflows → “Send webhook alerts to a channel”." };
  }
  return { ok: true, label: "Teams channel (Workflows link)", secret: url.toString() };
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export function slackPayload(report: ReportContent, appUrl: string) {
  const sections = report.sections.map((section) => `*${section.title}*\n${section.items.map((entry) => `• ${entry.text} _(${LABELS[entry.label]})_`).join("\n")}`);
  return {
    text: report.headline,
    blocks: [
      { type: "header", text: { type: "plain_text", text: clip(`Merismos weekly summary · ${report.weekOf}`, 150) } },
      { type: "section", text: { type: "mrkdwn", text: `*${clip(report.headline, 2900)}*` } },
      ...sections.map((text) => ({ type: "section", text: { type: "mrkdwn", text: clip(text, 2900) } })),
      { type: "section", text: { type: "mrkdwn", text: clip(`*Do this next:* ${report.nextTest.title}\n${report.nextTest.why}`, 2900) } },
      { type: "context", elements: [{ type: "mrkdwn", text: `<${appUrl}/reports|Open Merismos>` }] },
    ],
  };
}

export function googleChatPayload(report: ReportContent, appUrl: string) {
  const lines = [
    `*Merismos weekly summary · ${report.weekOf}*`,
    report.headline,
    ...report.sections.flatMap((section) => ["", `*${section.title}*`, ...section.items.map((entry) => `• ${entry.text} _(${LABELS[entry.label]})_`)]),
    "",
    `*Do this next:* ${report.nextTest.title}`,
    report.nextTest.why,
    "",
    `<${appUrl}/reports|Open Merismos>`,
  ];
  return { text: clip(lines.join("\n"), 4000) };
}

export function teamsPayload(report: ReportContent, appUrl: string) {
  return {
    type: "message",
    attachments: [
      {
        contentType: "application/vnd.microsoft.card.adaptive",
        contentUrl: null,
        content: {
          $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
          type: "AdaptiveCard",
          version: "1.4",
          body: [
            { type: "TextBlock", text: `Merismos weekly summary · ${report.weekOf}`, isSubtle: true, size: "Small", wrap: true },
            { type: "TextBlock", text: report.headline, weight: "Bolder", size: "Large", wrap: true },
            ...report.sections.flatMap((section) => [
              { type: "TextBlock", text: section.title, weight: "Bolder", spacing: "Medium", wrap: true },
              ...section.items.map((entry) => ({ type: "TextBlock", text: `• ${entry.text} (${LABELS[entry.label]})`, spacing: "Small", wrap: true })),
            ]),
            { type: "TextBlock", text: `Do this next: ${report.nextTest.title}`, weight: "Bolder", color: "Accent", spacing: "Medium", wrap: true },
            { type: "TextBlock", text: report.nextTest.why, spacing: "Small", wrap: true },
          ],
          actions: [{ type: "Action.OpenUrl", title: "Open Merismos", url: `${appUrl}/reports` }],
        },
      },
    ],
  };
}

/** A short notice (the agent's note) for a chat service: a title, sections of lines, and a link. */
export type ChatNotice = { title: string; sections: { title: string; lines: string[] }[]; link: string; linkLabel: string };

export function noticePayload(kind: Exclude<DeliveryKind, "email">, notice: ChatNotice) {
  if (kind === "slack") {
    return {
      text: notice.title,
      blocks: [
        { type: "header", text: { type: "plain_text", text: clip(notice.title, 150) } },
        ...notice.sections.map((section) => ({ type: "section", text: { type: "mrkdwn", text: clip(`*${section.title}*\n${section.lines.map((line) => `• ${line}`).join("\n")}`, 2900) } })),
        { type: "context", elements: [{ type: "mrkdwn", text: `<${notice.link}|${notice.linkLabel}>` }] },
      ],
    };
  }
  if (kind === "google_chat") {
    const lines = [`*${notice.title}*`, ...notice.sections.flatMap((section) => ["", `*${section.title}*`, ...section.lines.map((line) => `• ${line}`)]), "", `<${notice.link}|${notice.linkLabel}>`];
    return { text: clip(lines.join("\n"), 4000) };
  }
  return {
    type: "message",
    attachments: [
      {
        contentType: "application/vnd.microsoft.card.adaptive",
        contentUrl: null,
        content: {
          $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
          type: "AdaptiveCard",
          version: "1.4",
          body: [
            { type: "TextBlock", text: notice.title, weight: "Bolder", size: "Medium", wrap: true },
            ...notice.sections.flatMap((section) => [
              { type: "TextBlock", text: section.title, weight: "Bolder", spacing: "Medium", wrap: true },
              ...section.lines.map((line) => ({ type: "TextBlock", text: `• ${line}`, spacing: "Small", wrap: true })),
            ]),
          ],
          actions: [{ type: "Action.OpenUrl", title: notice.linkLabel, url: notice.link }],
        },
      },
    ],
  };
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function emailContent(report: ReportContent, appUrl: string): { subject: string; html: string; text: string } {
  const font = "font-family:Helvetica,Arial,sans-serif;";
  const sections = report.sections
    .map((section) => `<h3 style="${font}font-size:16px;margin:24px 0 8px;color:#1b1512">${escapeHtml(section.title)}</h3><ul style="${font}font-size:15px;line-height:1.55;color:#47413e;margin:0;padding-left:20px">${section.items.map((entry) => `<li style="margin:0 0 6px">${escapeHtml(entry.text)} <span style="color:#6a6560">(${LABELS[entry.label]})</span></li>`).join("")}</ul>`)
    .join("");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f5f3">
<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e3e3e0;padding:32px">
<p style="${font}font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#b5321e;font-weight:700;margin:0 0 12px">Merismos · week of ${escapeHtml(report.weekOf)}</p>
<h1 style="${font}font-size:24px;line-height:1.25;color:#1b1512;margin:0">${escapeHtml(report.headline)}</h1>
${sections}
<div style="background:#b5321e;color:#ffffff;padding:16px 18px;margin-top:28px">
<p style="${font}font-size:12px;letter-spacing:.06em;text-transform:uppercase;font-weight:700;margin:0 0 4px;opacity:.85">Do this next</p>
<p style="${font}font-size:17px;font-weight:700;margin:0 0 4px">${escapeHtml(report.nextTest.title)}</p>
<p style="${font}font-size:15px;line-height:1.5;margin:0">${escapeHtml(report.nextTest.why)}</p>
</div>
<p style="${font}font-size:14px;margin:24px 0 0"><a href="${escapeHtml(appUrl)}/reports" style="color:#b5321e">Open Merismos</a></p>
</div></body></html>`;
  const text = [
    `Merismos weekly summary · week of ${report.weekOf}`,
    "",
    report.headline,
    ...report.sections.flatMap((section) => ["", section.title, ...section.items.map((entry) => `- ${entry.text} (${LABELS[entry.label]})`)]),
    "",
    `Do this next: ${report.nextTest.title}`,
    report.nextTest.why,
    "",
    `Open Merismos: ${appUrl}/reports`,
  ].join("\n");
  return { subject: clip(`Your Monday summary: ${report.headline}`, 150), html, text };
}

/** A short message for the "Send a test" button. */
export function testContent(weekOf: string): ReportContent {
  return {
    weekOf,
    headline: "Merismos is connected. Your Monday summary will arrive here.",
    sections: [],
    nextTest: { title: "Nothing to do", why: "This is a test from the Weekly summary screen. The real summary arrives every Monday at 8:00 UTC." },
  };
}
