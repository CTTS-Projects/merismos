"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/data/connections";
import { getViewer } from "@/lib/data/viewer";
import { cleanMediaKit, mediaKitMissing, mediaKitSlug, type MediaKitContent } from "@/lib/publicity/rules";
import { twinContext } from "@/lib/research/route-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** The owner's side of the media kit: save it, and publish or hide it. */

export type MediaKitResult = { ok: true; slug: string; published: boolean } | { ok: false; error: string };

async function context() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspace: viewer.workspace };
}

const tableMissing = (code?: string) => code === "42P01";

export async function saveMediaKit(input: MediaKitContent): Promise<MediaKitResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { supabase, workspace } = found;
  const twin = await twinContext(workspace);
  const content = cleanMediaKit(input ?? {}, twin.approvedClaims);
  if ("error" in content) return { ok: false, error: content.error };

  const { data: existing, error: readError } = await supabase.from("media_kits").select("slug, published").eq("workspace_id", workspace.id).maybeSingle();
  if (readError) return { ok: false, error: tableMissing(readError.code) ? "The database needs an update first (migration 0017)." : "Couldn't save it. Try again." };
  // A published kit stays complete: saving can't take away what the page needs.
  if (existing?.published && mediaKitMissing(content).length) return { ok: false, error: `A published media kit needs ${mediaKitMissing(content).join(", ")}.` };
  const now = new Date().toISOString();

  if (existing) {
    const { error } = await supabase.from("media_kits").update({ content, updated_at: now }).eq("workspace_id", workspace.id);
    if (error) return { ok: false, error: "Couldn't save it. Try again." };
    await audit(supabase, workspace.id, "publicity.media_kit_saved", { slug: existing.slug });
    revalidatePath("/publicity");
    revalidatePath(`/m/${existing.slug}`);
    return { ok: true, slug: existing.slug, published: existing.published };
  }
  // A new kit: the business's name as the address, with a short tail if it's taken.
  for (const suffix of ["", crypto.randomUUID().slice(0, 4), crypto.randomUUID().slice(0, 6)]) {
    const slug = mediaKitSlug(workspace.name, suffix);
    const { error } = await supabase.from("media_kits").insert({ workspace_id: workspace.id, slug, content, updated_at: now });
    if (!error) {
      await audit(supabase, workspace.id, "publicity.media_kit_saved", { slug });
      revalidatePath("/publicity");
      return { ok: true, slug, published: false };
    }
    if (error.code !== "23505") return { ok: false, error: "Couldn't save it. Try again." };
  }
  return { ok: false, error: "Couldn't find a free address for the page. Try again." };
}

export async function setMediaKitPublished(published: boolean): Promise<MediaKitResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { supabase, workspace } = found;
  const { data: kit } = await supabase.from("media_kits").select("slug, content").eq("workspace_id", workspace.id).maybeSingle();
  if (!kit) return { ok: false, error: "Save the media kit first." };
  if (published) {
    const missing = mediaKitMissing(kit.content as MediaKitContent);
    if (missing.length) return { ok: false, error: `Add ${missing.join(", ")} first, then save.` };
  }
  const { error } = await supabase.from("media_kits").update({ published: Boolean(published), updated_at: new Date().toISOString() }).eq("workspace_id", workspace.id);
  if (error) return { ok: false, error: "Couldn't change it. Try again." };
  await audit(supabase, workspace.id, published ? "publicity.media_kit_published" : "publicity.media_kit_hidden", { slug: kit.slug });
  revalidatePath("/publicity");
  revalidatePath(`/m/${kit.slug}`);
  return { ok: true, slug: kit.slug, published: Boolean(published) };
}
