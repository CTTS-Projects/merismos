/**
 * The rules for the daily connection check, kept free of network and
 * database calls so they can be tested. src/lib/connect/health.ts runs them.
 */

/** What one check found. "unknown" means the platform couldn't be asked right now. */
export type Health =
  | { kind: "ok" }
  | { kind: "ending"; endsAt: string }
  | { kind: "broken"; message: string; expired: boolean }
  | { kind: "unknown"; message: string };

/** Warn this many days before a connection runs out. */
export const ENDING_SOON_DAYS = 10;

export function endingSoon(endsAt: string | null, now = Date.now(), days = ENDING_SOON_DAYS): boolean {
  if (!endsAt) return false;
  const at = Date.parse(endsAt);
  return Number.isFinite(at) && at - now < days * 86_400_000;
}

/** Network trouble and rate limits clear up by themselves: say nothing about them. */
export function isPassing(message: string): boolean {
  return /couldn.t reach|rate limit|try again in a (minute|few)|timed out|temporarily/i.test(message);
}

/**
 * What the workspace is told about, as a short key. The same key twice means
 * nothing new happened, so no second email. null means there's nothing to tell.
 */
export function alertKey(health: Health): string | null {
  if (health.kind === "broken") return `broken:${health.message}`;
  if (health.kind === "ending") return `ending:${health.endsAt.slice(0, 10)}`;
  return null;
}

export function shouldAlert(previous: string | null, health: Health): boolean {
  const key = alertKey(health);
  return key !== null && key !== previous;
}

/** The saved account isn't among the ones the login can still see. */
export function accountGone(chosenId: string | null, visible: { id: string }[]): boolean {
  return Boolean(chosenId) && !visible.some((account) => account.id === chosenId);
}

export function dayMonth(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** Why Facebook stopped accepting a token, from debug_token's error subcode. */
export function metaEndedReason(subcode: number | undefined): string {
  if (subcode === 458) return "Facebook says Merismos was removed from this Facebook login or business. Reconnect Facebook to continue.";
  if (subcode === 460) return "Facebook ended the connection after a password change. Reconnect Facebook to continue.";
  if (subcode === 463) return "The Facebook connection ran out. Reconnect Facebook to continue.";
  return "Facebook ended the connection. Reconnect Facebook to continue.";
}

export type AlertLine = { platform: string; health: Health };

/** One sentence per platform for the alert email. */
export function alertSentence({ platform, health }: AlertLine): string {
  if (health.kind === "broken") return `${platform} stopped working. ${health.message}`;
  if (health.kind === "ending") return `${platform} will stop working on ${dayMonth(health.endsAt)}. Reconnect it before then; it takes one click.`;
  return "";
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The email sent when an ad connection breaks or is about to run out. */
export function alertEmail(workspace: string, lines: AlertLine[], appUrl: string): { subject: string; html: string; text: string } {
  const broken = lines.filter((line) => line.health.kind === "broken");
  const names = lines.map((line) => line.platform);
  const subject = broken.length
    ? `${broken.map((line) => line.platform).join(" and ")} stopped working in Merismos`
    : `Reconnect ${names.join(" and ")} soon`;
  const link = `${appUrl.replace(/\/$/, "")}/ads`;
  const sentences = lines.map(alertSentence);
  const text = [`${workspace}`, "", ...sentences, "", `Open Ads to reconnect: ${link}`, "", "Merismos checks your ad connections every morning and only writes when something needs you."].join("\n");
  const html = [
    `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.5;color:#1b1512;max-width:560px">`,
    `<p style="margin:0 0 16px;color:#6b625b">${escapeHtml(workspace)}</p>`,
    ...sentences.map((sentence) => `<p style="margin:0 0 12px">${escapeHtml(sentence)}</p>`),
    `<p style="margin:20px 0"><a href="${escapeHtml(link)}" style="background:#b5321e;color:#fff;text-decoration:none;padding:10px 16px;display:inline-block">Open Ads to reconnect</a></p>`,
    `<p style="margin:0;color:#6b625b;font-size:13px">Merismos checks your ad connections every morning and only writes when something needs you.</p>`,
    `</div>`,
  ].join("");
  return { subject, html, text };
}
