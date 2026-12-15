import { randomUUID } from "node:crypto";
import { publicUrl } from "@/lib/pages/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { forwardEvent, loadConversionSettings } from "./send.ts";

/**
 * Sends a new landing page lead to Meta and TikTok as a "Lead" when the
 * business has set that up. Runs on the server after the visitor has their
 * answer; nothing it reads goes back to them.
 */
export async function forwardPageLead(slug: string, lead: { email: string; source: Record<string, string> }, visitor: { ip: string | null; userAgent: string | null }): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  const { data: page } = await admin.from("landing_pages").select("workspace_id").eq("slug", slug).maybeSingle();
  if (!page) return;
  const settings = await loadConversionSettings(admin, page.workspace_id as string);
  if (!settings?.sendPageLeads) return;
  const meta = Boolean(settings.metaPixel && settings.metaToken);
  const tiktok = Boolean(settings.tiktokPixel && settings.tiktokToken);
  if (!meta && !tiktok) return;
  await forwardEvent(admin, page.workspace_id as string, settings, {
    name: "Lead",
    id: `lead-${randomUUID()}`,
    time: Math.floor(Date.now() / 1000),
    email: lead.email,
    url: publicUrl(slug),
    ip: visitor.ip,
    userAgent: visitor.userAgent,
    fbclid: lead.source.fbclid ?? null,
    ttclid: lead.source.ttclid ?? null,
  }, "page");
}
