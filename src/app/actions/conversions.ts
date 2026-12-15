"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { encrypt, hasEncryptionKey } from "@/lib/crypto";
import { isMetaPixel, isTikTokPixel, newSiteKey, tokenHint, type ConversionEvent } from "@/lib/conversions/rules";
import { loadConversionSettings, sendToMeta, sendToTikTok } from "@/lib/conversions/send";
import { audit } from "@/lib/data/connections";
import { getViewer, isMissingSchema } from "@/lib/data/viewer";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** The owner's side of server-side conversions: pixels, tokens, the site key and test events. */

export type ConversionsResult = { ok: true; message: string; key?: string } | { ok: false; error: string };

async function context() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspace: viewer.workspace };
}

const MIGRATION = "The database needs updating first: migration 0012 runs on the next deploy.";

const saveInput = z.object({
  metaPixel: z.string().trim().max(40),
  metaToken: z.string().trim().max(1000),
  clearMetaToken: z.boolean(),
  tiktokPixel: z.string().trim().max(60),
  tiktokToken: z.string().trim().max(1000),
  clearTiktokToken: z.boolean(),
  sendPageLeads: z.boolean(),
});

export async function saveConversions(input: z.input<typeof saveInput>): Promise<ConversionsResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const parsed = saveInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't right." };
  const values = parsed.data;
  const tiktokPixel = values.tiktokPixel.toUpperCase();
  if (values.metaPixel && !isMetaPixel(values.metaPixel)) return { ok: false, error: "The Meta pixel ID is the number in Events Manager, e.g. 123456789012345." };
  if (tiktokPixel && !isTikTokPixel(tiktokPixel)) return { ok: false, error: "The TikTok pixel code is letters and numbers, e.g. C1A2B3C4D5E6F7G8H9I0." };
  if ((values.metaToken || values.tiktokToken) && !hasEncryptionKey()) return { ok: false, error: "Tokens can't be saved until CONNECTOR_ENCRYPTION_KEY is set on the server." };

  const row: Record<string, unknown> = { workspace_id: found.workspace.id, meta_pixel: values.metaPixel || null, tiktok_pixel: tiktokPixel || null, send_page_leads: values.sendPageLeads, updated_at: new Date().toISOString() };
  if (values.metaToken) Object.assign(row, { meta_token_ciphertext: encrypt(values.metaToken), meta_token_hint: tokenHint(values.metaToken) });
  else if (values.clearMetaToken) Object.assign(row, { meta_token_ciphertext: null, meta_token_hint: null });
  if (values.tiktokToken) Object.assign(row, { tiktok_token_ciphertext: encrypt(values.tiktokToken), tiktok_token_hint: tokenHint(values.tiktokToken) });
  else if (values.clearTiktokToken) Object.assign(row, { tiktok_token_ciphertext: null, tiktok_token_hint: null });

  const { error } = await found.supabase.from("conversion_settings").upsert(row, { onConflict: "workspace_id" });
  if (error) return { ok: false, error: isMissingSchema(error) ? MIGRATION : "Couldn't save. Try again." };
  await audit(found.supabase, found.workspace.id, "conversions.settings_saved", { meta: Boolean(values.metaPixel), tiktok: Boolean(tiktokPixel), pageLeads: values.sendPageLeads });
  revalidatePath("/tracking");
  return { ok: true, message: "Saved." };
}

/** A new site key, shown once. Replaces any earlier key straight away. */
export async function makeSiteKey(): Promise<ConversionsResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { key, hash, hint } = newSiteKey();
  const { error } = await found.supabase.from("conversion_settings").upsert({ workspace_id: found.workspace.id, site_key_hash: hash, site_key_hint: hint, updated_at: new Date().toISOString() }, { onConflict: "workspace_id" });
  if (error) return { ok: false, error: isMissingSchema(error) ? MIGRATION : "Couldn't make a key. Try again." };
  await audit(found.supabase, found.workspace.id, "conversions.site_key_made", { hint });
  revalidatePath("/tracking");
  return { ok: true, message: "Copy this key now: it won't be shown again. Any older key has stopped working.", key };
}

export async function removeSiteKey(): Promise<ConversionsResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { error } = await found.supabase.from("conversion_settings").update({ site_key_hash: null, site_key_hint: null, updated_at: new Date().toISOString() }).eq("workspace_id", found.workspace.id);
  if (error) return { ok: false, error: "Couldn't remove the key. Try again." };
  await audit(found.supabase, found.workspace.id, "conversions.site_key_removed", {});
  revalidatePath("/tracking");
  return { ok: true, message: "The key has stopped working." };
}

/**
 * Sends one made-up lead with the platform's test code, so it shows under
 * Test events and isn't counted as a real result.
 */
export async function sendTestEvent(platform: "meta" | "tiktok", testCode: string): Promise<ConversionsResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const code = testCode.trim();
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(code)) return { ok: false, error: "Copy the test code from the platform's Test events tab first, so the test isn't counted as a real lead." };
  const settings = await loadConversionSettings(found.supabase, found.workspace.id);
  const requestHeaders = await headers();
  const event: ConversionEvent = {
    name: "Lead",
    id: `test-${randomUUID()}`,
    time: Math.floor(Date.now() / 1000),
    email: "test@example.com",
    url: "https://merismos.io/p/test",
    ip: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: requestHeaders.get("user-agent")?.slice(0, 500) ?? null,
  };
  let outcome;
  if (platform === "meta") {
    if (!settings?.metaPixel || !settings.metaToken) return { ok: false, error: "Save the Meta pixel ID and access token first." };
    outcome = await sendToMeta(settings.metaPixel, settings.metaToken, [event], code);
  } else {
    if (!settings?.tiktokPixel || !settings.tiktokToken) return { ok: false, error: "Save the TikTok pixel code and access token first." };
    outcome = await sendToTikTok(settings.tiktokPixel, settings.tiktokToken, [event], code);
  }
  await found.supabase.from("conversion_events").insert({ workspace_id: found.workspace.id, event_name: "Lead", event_id: event.id, source: "test", sent: { [platform]: outcome.ok ? "sent" : outcome.detail } });
  revalidatePath("/tracking");
  return outcome.ok ? { ok: true, message: `${outcome.detail} Look for it under Test events.` } : { ok: false, error: outcome.detail };
}
