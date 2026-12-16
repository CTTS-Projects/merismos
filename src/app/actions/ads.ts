"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { forgetRecentAds, isPlatformError } from "@/lib/ads/check";
import { applyAdChange } from "@/lib/ads/drivers";
import { CryptoKeyError } from "@/lib/crypto";
import { closeAdTasks } from "@/lib/data/agent";
import { audit, chooseAccount, ConnectionError, markExpired, removeConnection } from "@/lib/data/connections";
import { getViewer } from "@/lib/data/viewer";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdActionResult = { ok: true; message: string } | { ok: false; error: string };

async function liveContext() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspaceId: viewer.workspace.id };
}

function describe(error: unknown): string {
  if (isPlatformError(error) || error instanceof ConnectionError || error instanceof CryptoKeyError) return error.message;
  console.error("[actions/ads]", error);
  return "That didn't work. Try again.";
}

const PLATFORMS = ["meta", "google", "tiktok", "x", "linkedin", "microsoft"] as const;
const platformSchema = z.enum(PLATFORMS).catch("meta");
// Meta: act_123…  Google: 1234567890 or 1234567890:9876543210 (account:manager).
// TikTok: a long number. X: a short code of letters and digits.
// LinkedIn: a number. Microsoft: customer:account, both numbers.
const ACCOUNT_ID = { meta: /^act_\d+$/, google: /^\d{10}(:\d{10})?$/, tiktok: /^\d{5,25}$/, x: /^[a-z0-9]{2,20}$/i, linkedin: /^\d{3,20}$/, microsoft: /^\d{3,20}:\d{3,20}$/ } as const;

export async function chooseAdAccount(formData: FormData): Promise<void> {
  const platform = platformSchema.parse(formData.get("platform"));
  const accountId = z.string().regex(ACCOUNT_ID[platform]).safeParse(formData.get("accountId"));
  const context = await liveContext();
  if (!accountId.success || !context) return;
  await chooseAccount(context.supabase, context.workspaceId, platform, accountId.data);
  forgetRecentAds(context.workspaceId, platform);
  await audit(context.supabase, context.workspaceId, `ads.${platform}.account_chosen`, { accountId: accountId.data });
  revalidatePath("/ads");
}

export async function disconnectAds(formData: FormData): Promise<void> {
  const platform = platformSchema.parse(formData.get("platform"));
  const context = await liveContext();
  if (!context) return;
  await removeConnection(context.supabase, context.workspaceId, platform);
  forgetRecentAds(context.workspaceId, platform);
  await audit(context.supabase, context.workspaceId, `ads.${platform}.disconnected`, {});
  revalidatePath("/ads");
}

/** Forgets this workspace's HubSpot connection. HubSpot itself is untouched. */
export async function disconnectHubspot(): Promise<void> {
  const context = await liveContext();
  if (!context) return;
  await removeConnection(context.supabase, context.workspaceId, "hubspot");
  await audit(context.supabase, context.workspaceId, "sales.hubspot.disconnected", {});
  revalidatePath("/ads");
}

const platformField = { platform: z.enum(PLATFORMS).default("meta") };
// Meta, Google and TikTok use numbers; X uses short codes of letters and digits.
const campaignId = z.string().regex(/^[A-Za-z0-9]{1,40}$/);
const fixSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause"), campaignId, ...platformField }),
  z.object({ action: z.literal("resume"), campaignId, ...platformField }),
  z.object({ action: z.literal("budget"), campaignId, dailyBudget: z.number().positive().max(1_000_000), ...platformField }),
]);

/**
 * Applies one change the person approved on screen (any ad platform):
 * pause, resume or a new daily budget. Checks the campaign belongs to the
 * connected account, caps a budget change at half up or down, and records it
 * in the audit log.
 */
export async function applyAdFix(input: z.input<typeof fixSchema>): Promise<AdActionResult> {
  const parsed = fixSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change isn't valid." };
  const fix = parsed.data;
  const context = await liveContext();
  if (!context) return { ok: false, error: "Sign in to make changes." };

  try {
    const result = await applyAdChange(context.supabase, context.workspaceId, fix, "you");
    if (result.ok) {
      await closeAdTasks(context.supabase, context.workspaceId, fix.platform, fix.campaignId, fix.action === "budget" ? "ads_scale" : fix.action === "pause" ? "ads_pause" : "ads_resume");
      revalidatePath("/ads");
    }
    return result;
  } catch (error) {
    if (isPlatformError(error) && error.expired) await markExpired(context.supabase, context.workspaceId, fix.platform);
    return { ok: false, error: describe(error) };
  }
}
