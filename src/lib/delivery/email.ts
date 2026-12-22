/**
 * Sends email through Resend (resend.com). Needs RESEND_API_KEY and
 * EMAIL_FROM (an address on a domain verified in Resend).
 */

export type SendResult = { sent: boolean; error?: string };

export function emailConfig(): { key: string; from: string } | null {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  return key && from ? { key, from } : null;
}

export function emailReady(): boolean {
  return emailConfig() !== null;
}

/** EMAIL_FROM's address with another display name, e.g. "Acme" <hello@merismos.io>. */
export function fromWithName(from: string, name: string): string {
  const address = from.match(/<([^>]+)>/)?.[1] ?? from;
  const clean = name.replace(/["<>\r\n\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  return clean ? `"${clean}" <${address.trim()}>` : from;
}

export async function sendEmail(message: {
  to: string[];
  subject: string;
  html: string;
  text: string;
  fromName?: string;
  replyTo?: string;
  headers?: Record<string, string>;
  /** Resend sends once per key, so a retried request doesn't send twice. */
  idempotencyKey?: string;
  timeoutMs?: number;
}): Promise<SendResult> {
  const config = emailConfig();
  if (!config) return { sent: false, error: "Email isn't set up yet: add RESEND_API_KEY and EMAIL_FROM." };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({
        from: message.fromName ? fromWithName(config.from, message.fromName) : config.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        ...(message.headers ? { headers: message.headers } : {}),
      }),
      signal: AbortSignal.timeout(message.timeoutMs ?? 15_000),
    });
    if (response.ok) return { sent: true };
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    if (response.status === 401 || response.status === 403) return { sent: false, error: "Resend rejected the key or the sending address. Check RESEND_API_KEY and that EMAIL_FROM uses your verified domain." };
    return { sent: false, error: `Resend returned ${response.status}${body.message ? `: ${body.message.slice(0, 160)}` : ""}.` };
  } catch {
    return { sent: false, error: "Couldn't reach Resend." };
  }
}

export { escapeHtml } from "./format.ts";
