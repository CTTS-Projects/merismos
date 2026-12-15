import { randomUUID } from "node:crypto";
import { z } from "zod";
import { cleanCurrency, EVENT_NAMES, hashSiteKey, isSiteKey, type ConversionEvent } from "@/lib/conversions/rules";
import { forwardEvent, loadConversionSettings } from "@/lib/conversions/send";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/events: a business's own website (or Zapier, Make, a checkout)
 * reports a lead or a sale. Authenticated by the business's site key, which
 * is secret: call this from a server, never from a web page.
 */

const bodySchema = z.object({
  event: z.enum(EVENT_NAMES),
  event_id: z.string().trim().min(1).max(100).optional(),
  time: z.union([z.number(), z.string()]).optional(),
  email: z.string().trim().max(254).optional(),
  phone: z.string().trim().max(40).optional(),
  value: z.coerce.number().min(0).max(999_999_999).optional(),
  currency: z.string().trim().max(3).optional(),
  url: z.string().trim().url().max(1000).optional(),
  ip: z.string().trim().max(64).optional(),
  user_agent: z.string().trim().max(500).optional(),
  fbclid: z.string().trim().max(500).optional(),
  fbc: z.string().trim().max(500).optional(),
  fbp: z.string().trim().max(200).optional(),
  ttclid: z.string().trim().max(500).optional(),
});

const WEEK = 7 * 24 * 60 * 60;

/** Seconds since 1970 from a number (seconds or milliseconds) or a date string; now when missing or out of range. */
function eventTime(value: number | string | undefined): number {
  const now = Math.floor(Date.now() / 1000);
  if (value === undefined) return now;
  const parsed = typeof value === "number" ? (value > 1e12 ? Math.floor(value / 1000) : Math.floor(value)) : Math.floor(Date.parse(value) / 1000);
  // Platforms only take events from the last 7 days, and none from the future.
  return Number.isFinite(parsed) && parsed <= now + 60 && parsed > now - WEEK ? Math.min(parsed, now) : now;
}

export async function POST(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const key = header.replace(/^Bearer\s+/i, "").trim() || request.headers.get("x-merismos-key")?.trim() || "";
  if (!isSiteKey(key)) return Response.json({ error: "Send your site key as: Authorization: Bearer msk_…" }, { status: 401 });

  const admin = createSupabaseAdminClient();
  if (!admin) return Response.json({ error: "Events aren't available yet on this server." }, { status: 503 });
  const { data: owner } = await admin.from("conversion_settings").select("workspace_id").eq("site_key_hash", hashSiteKey(key)).maybeSingle();
  if (!owner) return Response.json({ error: "That site key isn't valid. Make a new one in Merismos → Website check." }, { status: 401 });
  const workspaceId = owner.workspace_id as string;

  const minuteAgo = new Date(Date.now() - 60_000).toISOString();
  const { count } = await admin.from("conversion_events").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).eq("source", "site").gte("created_at", minuteAgo);
  if ((count ?? 0) >= 120) return Response.json({ error: "Too many events this minute. Slow down and retry." }, { status: 429, headers: { "Retry-After": "60" } });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return Response.json({ error: `"${issue?.path.join(".") || "body"}": ${issue?.message ?? "not valid"}. "event" must be one of ${EVENT_NAMES.join(", ")}.` }, { status: 400 });
  }
  const input = parsed.data;
  const currency = cleanCurrency(input.currency);
  if (input.value !== undefined && !currency) return Response.json({ error: "Send \"currency\" (e.g. \"USD\") with \"value\"." }, { status: 400 });

  const settings = await loadConversionSettings(admin, workspaceId);
  if (!settings) return Response.json({ error: "Set up conversions in Merismos first." }, { status: 409 });
  const event: ConversionEvent = {
    name: input.event,
    id: input.event_id ?? randomUUID(),
    time: eventTime(input.time),
    email: input.email,
    phone: input.phone,
    value: input.value ?? null,
    currency,
    url: input.url,
    ip: input.ip,
    userAgent: input.user_agent,
    fbclid: input.fbclid,
    fbc: input.fbc,
    fbp: input.fbp,
    ttclid: input.ttclid,
  };
  const result = await forwardEvent(admin, workspaceId, settings, event, "site");
  // A sale from someone who came in as a lead: they're a customer now, so their follow-up emails stop.
  if (event.name === "Purchase" && !result.duplicate && input.email?.includes("@")) {
    await admin
      .from("leads")
      .update({ customer_at: new Date().toISOString(), flow_next_at: null })
      .eq("workspace_id", workspaceId)
      .eq("email", input.email.trim().toLowerCase())
      .is("customer_at", null);
  }
  return Response.json({ ok: true, event_id: event.id, ...result });
}
