import { createHash, randomBytes } from "node:crypto";
import { escapeHtml } from "./delivery/format.ts";

/**
 * Invites to a business. The link carries a random token; the database only
 * keeps its SHA-256 hash, so reading the database never yields a working link.
 * Server-only (uses node:crypto).
 */

export const INVITE_DAYS = 14;

export function newInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

/** A token as it arrives in a link: base64url, 43 characters. Anything else is ignored before touching the database. */
export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function inviteLink(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/$/, "")}/join?token=${encodeURIComponent(token)}`;
}

export type InviteRole = "owner" | "editor";

export function roleWords(role: string): string {
  return role === "owner" ? "an owner" : "an editor";
}

/** The email an invited person receives. */
export function inviteEmail(input: { business: string; inviter: string; role: InviteRole; link: string }): { subject: string; html: string; text: string } {
  const business = input.business.trim() || "a business";
  const subject = `Join ${business} on Merismos`;
  const what = input.role === "owner"
    ? "As an owner you can do everything, including inviting people and removing the business."
    : "As an editor you can do everything except manage people and remove the business.";
  const text = [
    `${input.inviter} invited you to ${business} on Merismos, as ${roleWords(input.role)}.`,
    what,
    `Open this link to join. It works for ${INVITE_DAYS} days, and only with this email address:`,
    input.link,
    "If you weren't expecting this, you can ignore it.",
  ].join("\n\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f2ec;font-family:Helvetica,Arial,sans-serif;color:#1b1512">
<div style="max-width:520px;margin:0 auto;background:#fff;padding:28px;border:1px solid #e4ddd3">
<p style="margin:0 0 16px;font-size:18px;font-weight:600">Join ${escapeHtml(business)} on Merismos</p>
<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${escapeHtml(input.inviter)} invited you to ${escapeHtml(business)}, as ${roleWords(input.role)}.</p>
<p style="margin:0 0 20px;font-size:15px;line-height:1.5">${escapeHtml(what)}</p>
<p style="margin:0 0 20px"><a href="${escapeHtml(input.link)}" style="display:inline-block;background:#b5321e;color:#fff;text-decoration:none;font-weight:600;padding:12px 18px">Join ${escapeHtml(business)}</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#6b625a">The link works for ${INVITE_DAYS} days, and only with this email address. If you weren't expecting this, you can ignore it.</p>
</div></body></html>`;
  return { subject, html, text };
}
