import { z } from "zod";

/**
 * The emails Supabase Auth asks us to send (confirm your email, reset your
 * password and the rest), written and styled as Merismos rather than
 * Supabase's plain defaults. Pure, so it can be tested without sending.
 */

export const hookPayload = z.object({
  user: z.object({
    email: z.string().default(""),
    new_email: z.string().nullish(),
  }),
  email_data: z.object({
    token: z.string().default(""),
    token_hash: z.string().default(""),
    redirect_to: z.string().default(""),
    email_action_type: z.string(),
    site_url: z.string().default(""),
    token_new: z.string().default(""),
    token_hash_new: z.string().default(""),
    old_email: z.string().nullish(),
  }),
});

export type HookPayload = z.infer<typeof hookPayload>;
export type AuthEmail = { to: string; subject: string; html: string; text: string };
export type EmailSettings = { appUrl?: string; contactEmail?: string };

/** The link types the confirm page accepts; each one becomes a verifyOtp call there. */
export const LINK_TYPES = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const;
export type LinkType = (typeof LINK_TYPES)[number];
export const isLinkType = (value: unknown): value is LinkType => typeof value === "string" && (LINK_TYPES as readonly string[]).includes(value);

const INK = "#1b1512";
const INK_2 = "#47413e";
const INK_3 = "#6a6560";
const ACCENT = "#b5321e";
const CANVAS = "#f6f2ec";
const LINE = "#e3dfd9";
const FONT = "'Hanken Grotesk',Helvetica,Arial,sans-serif";

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Same-site paths only, so a link can't send people somewhere else after confirming. */
export function safePath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  return value;
}

function parseUrl(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");
const isLocal = (host: string) => host === "localhost" || host === "127.0.0.1";

/**
 * Which site the link opens, and where it goes after. Supabase only passes a
 * redirect address that is on its allow list, but the link is still kept to
 * merismos.io (with or without www), the Site URL, or this computer.
 */
export function linkTarget(data: Pick<HookPayload["email_data"], "redirect_to" | "site_url">, appUrl?: string): { origin: string; next: string | null } {
  const app = parseUrl(appUrl);
  const site = parseUrl(data.site_url);
  const trusted = new Set([app, site].filter((url): url is URL => url !== null).map((url) => bareHost(url.hostname)));
  const fallback = (app ?? site ?? new URL("https://merismos.io")).origin;

  const redirect = parseUrl(data.redirect_to);
  if (!redirect) return { origin: fallback, next: null };
  const allowed = isLocal(redirect.hostname) || (redirect.protocol === "https:" && trusted.has(bareHost(redirect.hostname)));
  if (!allowed) return { origin: fallback, next: null };
  const next = redirect.pathname.startsWith("/auth/") ? safePath(redirect.searchParams.get("next")) : safePath(`${redirect.pathname}${redirect.search}`);
  return { origin: redirect.origin, next: next === "/" ? null : next };
}

export function confirmUrl(origin: string, tokenHash: string, type: LinkType, next: string): string {
  const url = new URL("/auth/confirm", origin);
  url.searchParams.set("token_hash", tokenHash);
  url.searchParams.set("type", type);
  url.searchParams.set("next", next);
  return url.toString();
}

type Block = {
  subject: string;
  preheader: string;
  heading: string;
  lines: string[];
  button?: { label: string; url: string };
  code?: string;
  note: string;
};

/** Notices Supabase can send after a change, when they're turned on in its settings. */
const NOTICES: Record<string, { subject: string; line: string }> = {
  password_changed_notification: { subject: "Your Merismos password was changed", line: "The password for {email} was just changed." },
  email_changed_notification: { subject: "Your Merismos email was changed", line: "The email address for your Merismos account was just changed to {email}." },
  phone_changed_notification: { subject: "Your Merismos phone number was changed", line: "The phone number on the Merismos account for {email} was just changed." },
  identity_linked_notification: { subject: "A sign-in method was added to Merismos", line: "A new way to sign in was added to the Merismos account for {email}." },
  identity_unlinked_notification: { subject: "A sign-in method was removed from Merismos", line: "A way to sign in was removed from the Merismos account for {email}." },
  mfa_factor_enrolled_notification: { subject: "Two-step sign-in was turned on", line: "A two-step sign-in method was added to the Merismos account for {email}." },
  mfa_factor_unenrolled_notification: { subject: "Two-step sign-in was removed", line: "A two-step sign-in method was removed from the Merismos account for {email}." },
};

/**
 * The emails for one hook call. Usually one; a secure email change sends two
 * (one to each address). Types we don't know send nothing.
 */
export function authEmails(payload: HookPayload, settings: EmailSettings = {}): AuthEmail[] {
  const { user, email_data: data } = payload;
  const type = data.email_action_type;
  const { origin, next } = linkTarget(data, settings.appUrl);
  const contact = settings.contactEmail?.trim();
  const help = contact ? `If that wasn't you, reset your password now and write to ${contact}.` : "If that wasn't you, reset your password now.";
  const out: AuthEmail[] = [];
  const add = (to: string | null | undefined, block: Block) => {
    if (to) out.push({ to, ...render(block, origin) });
  };
  const link = (hash: string, linkType: LinkType, fallbackNext: string) => confirmUrl(origin, hash, linkType, next ?? fallbackNext);

  switch (type) {
    case "signup":
      if (!data.token_hash) break;
      add(user.email, {
        subject: "Confirm your email for Merismos",
        preheader: "One click and your account is ready.",
        heading: "Confirm your email",
        lines: [`Click the button to confirm ${user.email} and open your Merismos account.`],
        button: { label: "Confirm email", url: link(data.token_hash, "signup", "/onboarding") },
        note: "Didn't sign up? Ignore this email and no account is made.",
      });
      break;
    case "recovery":
      if (!data.token_hash) break;
      add(user.email, {
        subject: "Reset your Merismos password",
        preheader: "Choose a new password for your account.",
        heading: "Choose a new password",
        lines: [`Someone asked to reset the password for ${user.email}. Click the button to choose a new one.`],
        // Always the new-password page, whatever the request asked for.
        button: { label: "Choose a new password", url: confirmUrl(origin, data.token_hash, "recovery", "/reset-password") },
        note: "Didn't ask for this? Ignore this email and your password stays the same.",
      });
      break;
    case "magiclink":
    case "email":
      if (!data.token_hash) break;
      add(user.email, {
        subject: "Your Merismos sign-in link",
        preheader: "Sign in with one click.",
        heading: "Sign in to Merismos",
        lines: [`Click the button to sign in as ${user.email}.`],
        button: { label: "Sign in", url: link(data.token_hash, type, "/") },
        note: "Didn't ask for this? Ignore this email.",
      });
      break;
    case "invite":
      if (!data.token_hash) break;
      add(user.email, {
        subject: "You're invited to Merismos",
        preheader: "Accept the invite to create your account.",
        heading: "You're invited to Merismos",
        lines: [`Click the button to accept and create your account for ${user.email}.`],
        button: { label: "Accept invite", url: link(data.token_hash, "invite", "/onboarding") },
        note: "Not expecting this? Ignore this email.",
      });
      break;
    case "email_change": {
      // Supabase's names are crossed here: token_hash goes with the NEW
      // address and token_hash_new with the CURRENT one.
      const newEmail = user.new_email ?? "";
      if (newEmail && data.token_hash) {
        add(newEmail, {
          subject: "Confirm your new email for Merismos",
          preheader: "Confirm the change to this address.",
          heading: "Confirm your new email",
          lines: [`Click the button to use ${newEmail} for your Merismos account${user.email ? ` instead of ${user.email}` : ""}.`],
          button: { label: "Confirm new email", url: link(data.token_hash, "email_change", "/") },
          note: "Didn't ask for this? Ignore this email and nothing changes.",
        });
      }
      if (data.token_hash_new) {
        add(user.email, {
          subject: "Confirm your Merismos email change",
          preheader: "Confirm the change from this address.",
          heading: "Confirm your email change",
          lines: [`Someone asked to change the email for your Merismos account from ${user.email}${newEmail ? ` to ${newEmail}` : ""}. Click the button to confirm.`],
          button: { label: "Confirm the change", url: link(data.token_hash_new, "email_change", "/") },
          note: "Didn't ask for this? Ignore this email and nothing changes.",
        });
      }
      break;
    }
    case "reauthentication":
      if (!data.token) break;
      add(user.email, {
        subject: "Your Merismos confirmation code",
        preheader: "Enter this code to confirm it's you.",
        heading: "Your confirmation code",
        lines: ["Enter this code in Merismos to confirm it's you."],
        code: data.token,
        note: "Didn't ask for this? Change your password.",
      });
      break;
    default: {
      const notice = NOTICES[type];
      if (!notice) break;
      add(user.email, {
        subject: notice.subject,
        preheader: notice.line.replace("{email}", user.email),
        heading: notice.subject,
        lines: [notice.line.replace("{email}", user.email)],
        button: { label: "Reset your password", url: `${origin}/login?mode=reset` },
        note: help,
      });
    }
  }
  return out;
}

/** The Merismos mark (the apportioned square) as table cells, so it shows even when images are off. */
function markHtml(): string {
  const cell = (width: number, height: number, colour?: string, colspan?: number) =>
    `<td${colspan ? ` colspan="${colspan}"` : ""} width="${width}" height="${height}"${colour ? ` bgcolor="${colour}"` : ""} style="width:${width}px;height:${height}px;${colour ? `background:${colour};` : ""}font-size:0;line-height:0;mso-line-height-rule:exactly">&nbsp;</td>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="27" style="border-collapse:collapse;width:27px"><tr>${cell(16, 8, INK)}${cell(3, 8)}${cell(8, 8, ACCENT)}</tr><tr>${cell(16, 3, INK)}${cell(3, 3)}${cell(8, 3)}</tr><tr>${cell(27, 16, INK, 3)}</tr></table>`;
}

function render(block: Block, origin: string): { subject: string; html: string; text: string } {
  const host = new URL(origin).host.replace(/^www\./, "");
  const p = (text: string, style = "") => `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:1.6;color:${INK_2};${style}">${escapeHtml(text)}</p>`;
  const button = block.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr><td bgcolor="${ACCENT}" style="background:${ACCENT}"><a href="${escapeHtml(block.button.url)}" style="display:inline-block;padding:14px 24px;font-family:${FONT};font-size:16px;font-weight:600;line-height:1;color:#ffffff;text-decoration:none">${escapeHtml(block.button.label)}</a></td></tr></table>`
    : "";
  const code = block.code
    ? `<p style="margin:8px 0 24px;font-family:${FONT};font-size:32px;font-weight:600;letter-spacing:0.18em;color:${INK}">${escapeHtml(block.code)}</p>`
    : "";
  const fallbackLink = block.button
    ? `<p style="margin:0 0 24px;font-family:${FONT};font-size:13px;line-height:1.5;color:${INK_3}">Button not working? Paste this into your browser:<br><a href="${escapeHtml(block.button.url)}" style="color:${INK_3};word-break:break-all">${escapeHtml(block.button.url)}</a></p>`
    : "";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${escapeHtml(block.subject)}</title></head>
<body style="margin:0;padding:0;background:${CANVAS}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${CANVAS}">${escapeHtml(block.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${CANVAS}" style="background:${CANVAS}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td style="padding:0 0 20px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle">${markHtml()}</td><td valign="middle" style="padding-left:10px;font-family:${FONT};font-size:22px;font-weight:600;letter-spacing:-0.02em;color:${INK}">merismos</td></tr></table></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid ${LINE};border-top:3px solid ${ACCENT};padding:36px 32px 12px">
<h1 style="margin:0 0 16px;font-family:${FONT};font-size:26px;font-weight:600;letter-spacing:-0.02em;line-height:1.2;color:${INK}">${escapeHtml(block.heading)}</h1>
${block.lines.map((line) => p(line)).join("\n")}
${button}${code}${fallbackLink}
<p style="margin:0 0 24px;padding-top:16px;border-top:1px solid ${LINE};font-family:${FONT};font-size:14px;line-height:1.5;color:${INK_3}">${escapeHtml(block.note)}</p>
</td></tr>
<tr><td style="padding:20px 4px 0;font-family:${FONT};font-size:13px;line-height:1.5;color:${INK_3}">Merismos · <a href="${escapeHtml(origin)}" style="color:${INK_3}">${escapeHtml(host)}</a></td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    block.heading,
    "",
    ...block.lines,
    ...(block.button ? ["", `${block.button.label}: ${block.button.url}`] : []),
    ...(block.code ? ["", `Code: ${block.code}`] : []),
    "",
    block.note,
    "",
    `Merismos · ${host}`,
  ].join("\n");

  return { subject: block.subject, html, text };
}
