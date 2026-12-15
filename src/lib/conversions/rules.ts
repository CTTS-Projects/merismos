import { createHash, randomBytes } from "node:crypto";

/**
 * Server-side conversions: what Merismos sends to Meta and TikTok when someone
 * becomes a lead or buys. Email and phone are normalised and SHA-256 hashed
 * before they leave; nothing personal is kept. Pure apart from hashing, so tested.
 */

export const EVENT_NAMES = ["Lead", "Purchase", "CompleteRegistration", "Contact", "Schedule"] as const;
export type EventName = (typeof EVENT_NAMES)[number];

export const EVENT_WORDS: Record<EventName, string> = {
  Lead: "Lead",
  Purchase: "Sale",
  CompleteRegistration: "Sign-up",
  Contact: "Contact",
  Schedule: "Booking",
};

/** TikTok's standard event names for the same moments. */
const TIKTOK_EVENTS: Record<EventName, string> = {
  Lead: "SubmitForm",
  Purchase: "Purchase",
  CompleteRegistration: "CompleteRegistration",
  Contact: "Contact",
  Schedule: "Schedule",
};

export type ConversionEvent = {
  name: EventName;
  /** Same id for the same moment, so platforms count it once. */
  id: string;
  /** Seconds since 1970. */
  time: number;
  email?: string | null;
  phone?: string | null;
  value?: number | null;
  currency?: string | null;
  url?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  fbclid?: string | null;
  fbc?: string | null;
  fbp?: string | null;
  ttclid?: string | null;
};

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

export function hashEmail(email: string | null | undefined): string | null {
  const clean = email?.trim().toLowerCase();
  return clean && clean.includes("@") ? sha256(clean) : null;
}

/** Digits only, with the country code (a leading 00 is dropped). Null when too short to be a number. */
export function normalPhone(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}

/** Meta's click cookie built from an fbclid: fb.1.<milliseconds>.<fbclid>. */
export function fbcFromClick(fbclid: string | null | undefined, atMs: number): string | null {
  const clean = fbclid?.trim();
  return clean ? `fb.1.${atMs}.${clean}` : null;
}

export function isMetaPixel(value: string): boolean {
  return /^[0-9]{5,25}$/.test(value);
}

export function isTikTokPixel(value: string): boolean {
  return /^[A-Z0-9]{8,40}$/.test(value);
}

export function cleanCurrency(value: string | null | undefined): string | null {
  const clean = value?.trim().toUpperCase();
  return clean && /^[A-Z]{3}$/.test(clean) ? clean : null;
}

/** One event as Meta's Conversions API expects it. Website events need a browser; others are marked as from a system. */
export function metaEvent(event: ConversionEvent): Record<string, unknown> {
  const email = hashEmail(event.email);
  const phone = normalPhone(event.phone);
  const userData: Record<string, unknown> = {};
  if (email) userData.em = [email];
  if (phone) userData.ph = [sha256(phone)];
  if (event.ip) userData.client_ip_address = event.ip;
  if (event.userAgent) userData.client_user_agent = event.userAgent;
  const fbc = event.fbc?.trim() || fbcFromClick(event.fbclid, event.time * 1000);
  if (fbc) userData.fbc = fbc;
  if (event.fbp?.trim()) userData.fbp = event.fbp.trim();
  const body: Record<string, unknown> = {
    event_name: event.name,
    event_time: event.time,
    event_id: event.id,
    action_source: event.userAgent ? "website" : "system_generated",
    user_data: userData,
  };
  if (event.url) body.event_source_url = event.url;
  const currency = cleanCurrency(event.currency);
  if (event.value != null && currency) body.custom_data = { value: event.value, currency };
  return body;
}

/** One event as TikTok's Events API expects it. */
export function tiktokEvent(event: ConversionEvent): Record<string, unknown> {
  const user: Record<string, unknown> = {};
  const email = hashEmail(event.email);
  const phone = normalPhone(event.phone);
  if (email) user.email = email;
  if (phone) user.phone = sha256(`+${phone}`);
  if (event.ttclid?.trim()) user.ttclid = event.ttclid.trim();
  if (event.ip) user.ip = event.ip;
  if (event.userAgent) user.user_agent = event.userAgent;
  const body: Record<string, unknown> = { event: TIKTOK_EVENTS[event.name], event_time: event.time, event_id: event.id, user };
  const currency = cleanCurrency(event.currency);
  if (event.value != null && currency) body.properties = { value: event.value, currency };
  if (event.url) body.page = { url: event.url };
  return body;
}

/** Whether an event carries anything a platform can match to a person. */
export function canMatch(event: ConversionEvent): boolean {
  return Boolean(hashEmail(event.email) || normalPhone(event.phone) || event.fbclid || event.fbc || event.ttclid || (event.ip && event.userAgent));
}

/** A new site key: shown once, stored only as its SHA-256. */
export function newSiteKey(): { key: string; hash: string; hint: string } {
  const key = `msk_${randomBytes(24).toString("base64url")}`;
  return { key, hash: hashSiteKey(key), hint: key.slice(-4) };
}

export function hashSiteKey(key: string): string {
  return sha256(key.trim());
}

export function isSiteKey(value: string): boolean {
  return /^msk_[A-Za-z0-9_-]{32}$/.test(value.trim());
}

/** The last characters of a token, to show which one is saved. */
export function tokenHint(token: string): string {
  return token.trim().slice(-4);
}
