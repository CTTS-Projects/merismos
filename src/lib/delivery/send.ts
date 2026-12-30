import type { DeliveryKind, DeliveryResult } from "@/lib/research/types";
import { sendEmail, type SendResult } from "./email";
import { merismosFooter } from "./footer";
import { CHANNEL_NAMES, emailContent, googleChatPayload, noticePayload, parseTarget, slackPayload, teamsPayload, type ChatNotice, type ReportContent } from "./format";

/** A saved destination with its decrypted link, ready to send to. */
export type DeliverableChannel = { id: string; kind: DeliveryKind; label: string; recipients: string[] | null; secret: string | null };

async function postJson(url: string, body: unknown, service: string): Promise<SendResult> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return { sent: true };
    if ([403, 404, 410].includes(response.status)) return { sent: false, error: `${service} says this link doesn't work any more (${response.status}). Make a new link and add it again.` };
    const detail = (await response.text().catch(() => "")).slice(0, 140);
    return { sent: false, error: `${service} returned ${response.status}${detail ? `: ${detail}` : ""}.` };
  } catch {
    return { sent: false, error: `Couldn't reach ${service}.` };
  }
}

export async function deliver(channel: DeliverableChannel, report: ReportContent, appUrl: string): Promise<DeliveryResult> {
  const base = { kind: channel.kind, label: channel.label };
  if (channel.kind === "email") {
    if (!channel.recipients?.length) return { ...base, sent: false, error: "No email addresses saved." };
    const footer = {
      ...merismosFooter(),
      note: "A Merismos workspace selected this address to receive its weekly summary. To stop receiving it, remove the address in Merismos or reply to request removal.",
      preference: { label: "Manage weekly summary delivery", url: `${appUrl}/reports#report-channels` },
    };
    const email = emailContent(report, appUrl);
    return { ...base, ...(await sendEmail({ to: channel.recipients, ...email, footer })) };
  }
  if (!channel.secret) return { ...base, sent: false, error: "This link couldn't be unlocked. Remove it and add it again." };
  // Check the stored link again before posting, so only real chat services are ever called.
  const target = parseTarget(channel.kind, channel.secret);
  if (!target.ok || !target.secret) return { ...base, sent: false, error: "This link isn't valid any more. Remove it and add it again." };
  const service = CHANNEL_NAMES[channel.kind];
  const body = channel.kind === "slack" ? slackPayload(report, appUrl) : channel.kind === "teams" ? teamsPayload(report, appUrl) : googleChatPayload(report, appUrl);
  return { ...base, ...(await postJson(target.secret, body, service)) };
}

export function deliverAll(channels: DeliverableChannel[], report: ReportContent, appUrl: string): Promise<DeliveryResult[]> {
  return Promise.all(channels.map((channel) => deliver(channel, report, appUrl)));
}

/** Posts a short notice (the agent's note) to a chat destination. Email destinations are skipped: the agent emails owners and editors itself. */
export async function deliverNotice(channel: DeliverableChannel, notice: ChatNotice): Promise<DeliveryResult> {
  const base = { kind: channel.kind, label: channel.label };
  if (channel.kind === "email") return { ...base, sent: false, error: "Email destinations get the weekly summary only." };
  if (!channel.secret) return { ...base, sent: false, error: "This link couldn't be unlocked. Remove it and add it again." };
  const target = parseTarget(channel.kind, channel.secret);
  if (!target.ok || !target.secret) return { ...base, sent: false, error: "This link isn't valid any more. Remove it and add it again." };
  return { ...base, ...(await postJson(target.secret, noticePayload(channel.kind, notice), CHANNEL_NAMES[channel.kind])) };
}
