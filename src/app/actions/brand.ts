"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/data/connections";
import { getViewer } from "@/lib/data/viewer";
import { checkLogo, cleanBrandEvidence, cleanBrandSource, cleanKit, type BrandColours, type BrandEvidence, type BrandFonts, type BrandVoice, type LogoSource } from "@/lib/brand/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Saves the brand kit: colours, fonts, logo and tone of voice. */

export type BrandSaveResult = { ok: true; savedAt: string } | { ok: false; error: string };

export type BrandKitInput = {
  workspaceId?: string;
  colours: BrandColours;
  fonts: BrandFonts;
  voice: BrandVoice;
  logo: string | null;
  logoSource: LogoSource | null;
  sourceUrl: string | null;
  evidence?: BrandEvidence;
};

export async function saveBrandKit(input: BrandKitInput): Promise<BrandSaveResult> {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return { ok: false, error: "Sign in first." };
  const workspaceId = viewer.workspace.id;
  if (input?.workspaceId && input.workspaceId !== workspaceId) return { ok: false, error: "Switch back to this business before saving its brand kit." };

  const clean = cleanKit(input ?? {});
  const logo = checkLogo(typeof input?.logo === "string" ? input.logo : null);
  if (logo && typeof logo === "object") return { ok: false, error: logo.error };
  const logoSource: LogoSource | null = logo ? (["website", "upload", "made"].includes(String(input.logoSource)) ? input.logoSource : "upload") : null;
  const sourceUrl = cleanBrandSource(input?.sourceUrl);
  const evidence = cleanBrandEvidence(input?.evidence);
  if (logoSource !== "website") evidence.logo = null;
  const savedAt = new Date().toISOString();

  const { error } = await supabase
    .from("brand_kits")
    .upsert({ workspace_id: workspaceId, colours: clean.colours, fonts: clean.fonts, voice: clean.voice, logo, logo_source: logoSource, source_url: sourceUrl, source_details: evidence, updated_at: savedAt }, { onConflict: "workspace_id" });
  if (error) {
    const needsMigration = ["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code);
    return { ok: false, error: needsMigration ? "The database needs the latest brand kit migration (0019)." : "Couldn't save it. Try again." };
  }
  await audit(supabase, workspaceId, "brand.saved", { logo: logoSource, voice: clean.voice.traits.length > 0 });
  revalidatePath("/brand");
  return { ok: true, savedAt };
}
