import { createHash } from "node:crypto";
import type { Meeting } from "./types.ts";

/**
 * Cal.com API v2: which of the people a campaign emailed booked a meeting.
 * Each workspace pastes its own Cal.com API key. Read-only: Merismos never
 * creates, moves or cancels a booking. No imports from "@/", so tests can
 * load it.
 */

const BASE = (process.env.CALCOM_BASE_URL ?? "https://api.cal.com").replace(/\/$/, "");
/** The bookings endpoint's version header, per Cal.com's API reference. */
const BOOKINGS_VERSION = "2026-05-01";

export class CalcomError extends Error {
  expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

export function describeCalcomError(status: number, message: string): CalcomError {
  if (status === 401) return new CalcomError("Cal.com didn't accept the API key. Create a new one in Cal.com (Settings → Security → API keys) and connect again.", true);
  if (status === 403) return new CalcomError("This Cal.com key can't read bookings. Create a new key and connect again.", true);
  if (status === 429) return new CalcomError("Cal.com is busy with too many requests. Try again in a minute.");
  return new CalcomError(`Cal.com said: ${message.slice(0, 200) || `error ${status}`}`);
}

type BookingRow = {
  id?: number | string;
  uid?: string;
  title?: string;
  start?: string;
  status?: string;
  createdAt?: string;
  attendees?: { email?: string | null; displayEmail?: string | null }[];
};

type BookingsPage = { status?: string; data?: BookingRow[]; pagination?: { nextCursor?: string | null; hasMore?: boolean } };

async function get(key: string, query: URLSearchParams): Promise<BookingsPage> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/v2/bookings?${query}`, {
      headers: { Authorization: `Bearer ${key}`, "cal-api-version": BOOKINGS_VERSION },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new CalcomError("Couldn't reach Cal.com. Try again.");
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const record = (data ?? {}) as { error?: { message?: string } | string; message?: string };
    const message = typeof record.error === "string" ? record.error : record.error?.message ?? record.message ?? text;
    throw describeCalcomError(response.status, message);
  }
  return (data ?? {}) as BookingsPage;
}

/** Proves a key can read bookings, with one tiny request. */
export async function checkCalcomKey(key: string): Promise<void> {
  await get(key, new URLSearchParams({ limit: "1" }));
}

export type Booking = { id: string; title: string; start: string; status: string; createdAt: string; emails: string[] };

/** Bookings made since a date, newest first, up to 500. */
export async function bookingsSince(key: string, since: string): Promise<Booking[]> {
  const found: Booking[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 5; page += 1) {
    const query = new URLSearchParams({ afterCreatedAt: since, sortCreated: "desc", limit: "100" });
    if (cursor) query.set("cursor", cursor);
    const data = await get(key, query);
    for (const row of data.data ?? []) {
      found.push({
        id: String(row.uid ?? row.id ?? ""),
        title: row.title ?? "",
        start: row.start ?? "",
        status: row.status ?? "",
        createdAt: row.createdAt ?? "",
        emails: (row.attendees ?? []).flatMap((attendee) => [attendee.email, attendee.displayEmail]).filter((email): email is string => Boolean(email)).map((email) => email.trim().toLowerCase()),
      });
    }
    cursor = data.pagination?.hasMore ? data.pagination.nextCursor ?? null : null;
    if (!cursor) break;
  }
  return found.filter((booking) => booking.id);
}

/** A one-way fingerprint of an email address, to match bookings without keeping the list. */
export function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

/**
 * Meetings booked by people this campaign emailed, after it started.
 * Cancelled and rejected bookings don't count. Pure.
 */
export function campaignMeetings(bookings: Booking[], hashes: Set<string>, startedAt: string | null): Meeting[] {
  const since = startedAt ? Date.parse(startedAt) : 0;
  const meetings: Meeting[] = [];
  for (const booking of bookings) {
    if (["cancelled", "rejected"].includes(booking.status)) continue;
    if (booking.createdAt && Date.parse(booking.createdAt) < since) continue;
    const email = booking.emails.find((address) => hashes.has(emailHash(address)));
    if (!email) continue;
    meetings.push({ id: booking.id, email, start: booking.start, status: booking.status, title: booking.title.slice(0, 200) });
  }
  return meetings;
}
