import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { MediaKitView, type ShownMediaKit } from "@/components/publicity/media-kit-view";
import { pageBrand, type BrandColours } from "@/lib/brand/rules";
import { EMPTY_MEDIA_KIT, type MediaKitContent } from "@/lib/publicity/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * A business's media kit at merismos.io/m/<slug>. Published kits come through
 * a database function that returns only what's shown; people in the business
 * can also preview an unpublished one.
 */

const isSlug = (value: string) => /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(value);

type Row = { slug: string; business: string; content: Partial<MediaKitContent> | null; logo: string | null; colours: Partial<BrandColours> | null };

function shown(row: Row, published: boolean): ShownMediaKit {
  const brand = pageBrand({ logo: row.logo, colours: row.colours })!;
  return { slug: row.slug, business: row.business, content: { ...EMPTY_MEDIA_KIT, ...(row.content ?? {}) }, logo: row.logo, colours: row.colours ?? {}, brand: brand.brand, onBrand: brand.onBrand, published };
}

const loadKit = cache(async (slug: string): Promise<ShownMediaKit | null> => {
  if (!isSlug(slug)) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.rpc("media_kit_public", { p_slug: slug });
  const row = (Array.isArray(data) ? data[0] : null) as Row | null;
  if (row) return shown(row, true);
  // Not published: only people in the business can read it (row-level security decides).
  const { data: own } = await supabase.from("media_kits").select("slug, content, workspace_id, workspaces(name)").eq("slug", slug).maybeSingle();
  if (!own) return null;
  const { data: kit } = await supabase.from("brand_kits").select("logo, colours").eq("workspace_id", own.workspace_id).maybeSingle();
  const business = (own.workspaces as unknown as { name: string } | null)?.name ?? "";
  return shown({ slug: own.slug, business, content: own.content as Partial<MediaKitContent>, logo: (kit?.logo as string | null) ?? null, colours: (kit?.colours as Partial<BrandColours> | null) ?? null }, false);
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const kit = await loadKit(slug);
  if (!kit) return { title: { absolute: "Page not found" }, robots: { index: false } };
  return {
    title: { absolute: `${kit.business}: media kit` },
    description: kit.content.oneLiner || undefined,
    robots: kit.published ? undefined : { index: false, follow: false },
  };
}

export default async function MediaKitPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const kit = await loadKit(slug);
  if (!kit) notFound();
  return <MediaKitView kit={kit} />;
}
