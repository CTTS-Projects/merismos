import { timingSafeEqual } from "node:crypto";

/** Vercel Cron calls scheduled routes with "Authorization: Bearer $CRON_SECRET". */
export function cronAuthorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return Boolean(secret) && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}
