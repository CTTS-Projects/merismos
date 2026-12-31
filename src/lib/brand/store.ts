import type { SupabaseClient } from "@supabase/supabase-js";
import { brandVoiceText, cleanBrandEvidence, cleanBrandSource, DEFAULT_COLOURS, EMPTY_VOICE, emptyKit, type BrandColours, type BrandKit, type BrandVoice } from "./rules.ts";

export { brandVoiceText };

type Row = { colours: Partial<BrandColours> | null; fonts: { heading?: string; body?: string } | null; logo: string | null; logo_source: BrandKit["logoSource"]; voice: Partial<BrandVoice> | null; source_url: string | null; source_details?: unknown; updated_at: string };

export function kitFromRow(row: Row): BrandKit {
  return {
    colours: { ...DEFAULT_COLOURS, ...(row.colours ?? {}) },
    fonts: { heading: row.fonts?.heading ?? "", body: row.fonts?.body ?? "" },
    logo: row.logo,
    logoSource: row.logo_source,
    voice: { ...EMPTY_VOICE, ...(row.voice ?? {}) },
    sourceUrl: cleanBrandSource(row.source_url),
    evidence: cleanBrandEvidence(row.source_details),
    updatedAt: row.updated_at,
  };
}

/** The business's brand kit, or null when none is saved (or the table isn't there yet). */
export async function getBrandKit(supabase: SupabaseClient, workspaceId: string): Promise<BrandKit | null> {
  const { data, error } = await supabase.from("brand_kits").select("*").eq("workspace_id", workspaceId).maybeSingle();
  if (error || !data) return null;
  return kitFromRow(data as Row);
}

export async function brandKitOrEmpty(supabase: SupabaseClient, workspaceId: string): Promise<BrandKit> {
  return (await getBrandKit(supabase, workspaceId)) ?? emptyKit();
}

/** The tone of voice for writing prompts. Empty when there's no kit; never fails the writing. */
export async function brandVoiceFor(supabase: SupabaseClient, workspaceId: string): Promise<string> {
  const kit = await getBrandKit(supabase, workspaceId).catch(() => null);
  return kit ? brandVoiceText(kit) : "";
}
