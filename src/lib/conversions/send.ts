import type { SupabaseClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/crypto";
import { canMatch, metaEvent, tiktokEvent, type ConversionEvent } from "./rules.ts";

/**
 * Sends conversion events to Meta's Conversions API and TikTok's Events API,
 * and logs each one (event, value and what each platform said; no personal data).
 */

const META_GRAPH = "https://graph.facebook.com/v27.0";
const TIKTOK_TRACK = "https://business-api.tiktok.com/open_api/v1.3/event/track/";

export type SendOutcome = { ok: true; detail: string } | { ok: false; detail: string };

export type ConversionSettings = {
  metaPixel: string | null;
  metaToken: string | null;
  metaTokenHint: string | null;
  tiktokPixel: string | null;
  tiktokToken: string | null;
  tiktokTokenHint: string | null;
  siteKeyHint: string | null;
  sendPageLeads: boolean;
};

const clip = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 160);

export async function sendToMeta(pixel: string, token: string, events: ConversionEvent[], testCode?: string): Promise<SendOutcome> {
  try {
    const response = await fetch(`${META_GRAPH}/${pixel}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: events.map(metaEvent), access_token: token, ...(testCode ? { test_event_code: testCode } : {}) }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await response.json().catch(() => ({}))) as { events_received?: number; error?: { message?: string; code?: number } };
    if (response.ok && typeof data.events_received === "number") return { ok: true, detail: `Meta received ${data.events_received} event${data.events_received === 1 ? "" : "s"}.` };
    const message = data.error?.message ?? `HTTP ${response.status}`;
    if (data.error?.code === 190) return { ok: false, detail: "Meta says the access token isn't valid any more. Generate a new one in Events Manager." };
    if (/permission|does not exist|cannot be loaded/i.test(message)) return { ok: false, detail: `Meta refused: ${clip(message)} Check the pixel ID and that the token was made for this pixel.` };
    return { ok: false, detail: `Meta refused: ${clip(message)}` };
  } catch {
    return { ok: false, detail: "Couldn't reach Meta." };
  }
}

export async function sendToTikTok(pixel: string, token: string, events: ConversionEvent[], testCode?: string): Promise<SendOutcome> {
  try {
    const response = await fetch(TIKTOK_TRACK, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Access-Token": token },
      body: JSON.stringify({ event_source: "web", event_source_id: pixel, data: events.map(tiktokEvent), ...(testCode ? { test_event_code: testCode } : {}) }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await response.json().catch(() => ({}))) as { code?: number; message?: string };
    if (response.ok && data.code === 0) return { ok: true, detail: "TikTok accepted it." };
    if (data.code === 40001 || data.code === 40105) return { ok: false, detail: "TikTok says the access token isn't valid. Generate a new one in TikTok Events Manager." };
    return { ok: false, detail: `TikTok refused: ${clip(data.message ?? `HTTP ${response.status}`)}${data.code ? ` (code ${data.code})` : ""}` };
  } catch {
    return { ok: false, detail: "Couldn't reach TikTok." };
  }
}

type SettingsRow = {
  meta_pixel: string | null;
  meta_token_ciphertext: string | null;
  meta_token_hint: string | null;
  tiktok_pixel: string | null;
  tiktok_token_ciphertext: string | null;
  tiktok_token_hint: string | null;
  site_key_hint: string | null;
  send_page_leads: boolean;
};

function open(sealed: string | null): string | null {
  if (!sealed) return null;
  try {
    return decrypt(sealed);
  } catch {
    return null;
  }
}

/** The business's settings with tokens decrypted, or null when nothing is set (or before migration 0012). */
export async function loadConversionSettings(supabase: SupabaseClient, workspaceId: string): Promise<ConversionSettings | null> {
  const { data, error } = await supabase
    .from("conversion_settings")
    .select("meta_pixel, meta_token_ciphertext, meta_token_hint, tiktok_pixel, tiktok_token_ciphertext, tiktok_token_hint, site_key_hint, send_page_leads")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as SettingsRow;
  return {
    metaPixel: row.meta_pixel,
    metaToken: open(row.meta_token_ciphertext),
    metaTokenHint: row.meta_token_hint,
    tiktokPixel: row.tiktok_pixel,
    tiktokToken: open(row.tiktok_token_ciphertext),
    tiktokTokenHint: row.tiktok_token_hint,
    siteKeyHint: row.site_key_hint,
    sendPageLeads: row.send_page_leads,
  };
}

export type ForwardResult = { duplicate: boolean; meta: string; tiktok: string };

/**
 * Logs one event, then sends it to each platform that's set up. An event id
 * already logged for this business isn't sent again.
 */
export async function forwardEvent(
  supabase: SupabaseClient,
  workspaceId: string,
  settings: ConversionSettings,
  event: ConversionEvent,
  source: "page" | "site" | "test",
  testCode?: { meta?: string; tiktok?: string },
): Promise<ForwardResult> {
  const { data: logged, error } = await supabase
    .from("conversion_events")
    .insert({ workspace_id: workspaceId, event_name: event.name, event_id: event.id, source, value: event.value ?? null, currency: event.currency ?? null })
    .select("id")
    .single();
  if (error?.code === "23505") return { duplicate: true, meta: "already sent", tiktok: "already sent" };

  const matchable = canMatch(event);
  const [meta, tiktok] = await Promise.all([
    settings.metaPixel && settings.metaToken
      ? matchable ? sendToMeta(settings.metaPixel, settings.metaToken, [event], testCode?.meta) : Promise.resolve<SendOutcome>({ ok: false, detail: "Nothing to match it to a person (no email, phone or click id)." })
      : Promise.resolve(null),
    settings.tiktokPixel && settings.tiktokToken
      ? matchable ? sendToTikTok(settings.tiktokPixel, settings.tiktokToken, [event], testCode?.tiktok) : Promise.resolve<SendOutcome>({ ok: false, detail: "Nothing to match it to a person (no email, phone or click id)." })
      : Promise.resolve(null),
  ]);
  const word = (outcome: SendOutcome | null) => (outcome === null ? "off" : outcome.ok ? "sent" : outcome.detail);
  const sent = { meta: word(meta), tiktok: word(tiktok) };
  if (logged) await supabase.from("conversion_events").update({ sent }).eq("id", logged.id);
  return { duplicate: false, ...sent };
}
