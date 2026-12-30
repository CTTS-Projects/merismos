import { addEmailFooter, merismosFooter, type EmailFooter } from "./footer.ts";

/**
 * Sends email through Resend (resend.com). Needs RESEND_API_KEY and
 * EMAIL_FROM (an address on a domain verified in Resend).
 */

export type SendResult = { sent: boolean; error?: string };

/** Reports actionable provider failures without exposing the request or its credentials. */
export function resendSendError(status: number, body: { name?: string; message?: string }, from: string): string {
  const code = body.name;
  const reason = typeof body.message === "string" ? body.message : "";
  if (code === "suspended_api_key") return "Resend suspended the sending key. Check its status under Resend → API Keys.";
  if (code === "restricted_api_key" || code === "invalid_permission") {
    return "Resend refused this key's sending permissions. In Resend → API Keys, check that the key is active and can send from your sender domain.";
  }
  if (status === 401 || code === "invalid_api_key" || /api key is invalid/i.test(reason)) {
    return "Resend rejected the key used by this deployment. Check the active key under Resend → API Keys and the deployed RESEND_API_KEY.";
  }
  if (status === 403) {
    if (/only send testing emails/i.test(reason)) return "Resend is using a test sender. Verify a sending domain and use an address on it for EMAIL_FROM.";
    if (/domain[^.\n]*not verified|verify (?:your|the) domain/i.test(reason)) {
      const domain = from.match(/@([a-z0-9.-]+)>?$/i)?.[1];
      return `Resend hasn’t verified ${domain ?? "your sender domain"} for sending. Open Resend → Domains and check the sending DNS records.`;
    }
    return "Resend blocked this send. Open Resend → Logs and check the latest POST /emails request for the reason.";
  }
  return `Resend returned ${status}${reason ? `: ${reason.slice(0, 160)}` : ""}.`;
}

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
  footer?: EmailFooter;
  headers?: Record<string, string>;
  /** Resend sends once per key, so a retried request doesn't send twice. */
  idempotencyKey?: string;
  timeoutMs?: number;
}): Promise<SendResult> {
  const config = emailConfig();
  if (!config) return { sent: false, error: "Email isn't set up yet: add RESEND_API_KEY and EMAIL_FROM." };
  const footer = message.footer ?? merismosFooter();
  const content = addEmailFooter(message, footer);
  const replyTo = message.replyTo || footer.contactEmail;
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
        ...content,
        ...(replyTo ? { reply_to: replyTo } : {}),
        ...(message.headers ? { headers: message.headers } : {}),
      }),
      signal: AbortSignal.timeout(message.timeoutMs ?? 15_000),
    });
    if (response.ok) return { sent: true };
    const body = (await response.json().catch(() => null)) as { name?: string; message?: string } | null;
    return { sent: false, error: resendSendError(response.status, body ?? {}, config.from) };
  } catch {
    return { sent: false, error: "Couldn't reach Resend." };
  }
}

export { escapeHtml } from "./format.ts";
