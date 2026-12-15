import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { LandingView, type ShownPage } from "@/components/pages/landing-view";
import { chooseVersion, cleanSource, isSlug, type LandingVersion, type VersionKey } from "@/lib/pages/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * A landing page as visitors see it, at merismos.io/p/<slug>. Live pages come
 * through a database function that returns only what's shown here. People in
 * the business can also see drafts and paused pages, marked as a preview.
 */


const loadPage = cache(async (slug: string): Promise<ShownPage | null> => {
  if (!isSlug(slug)) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.rpc("landing_public", { p_slug: slug });
  const row = (Array.isArray(data) ? data[0] : null) as { slug: string; name: string; business: string; versions: LandingVersion[]; winner: VersionKey | null; ask_company: boolean; ask_message: boolean; privacy_url: string | null } | null;
  if (row) return { slug: row.slug, name: row.name, business: row.business, versions: row.versions ?? [], winner: row.winner, askCompany: row.ask_company, askMessage: row.ask_message, privacyUrl: row.privacy_url, live: true };
  // Not live: only people in the business can read it (row-level security decides).
  const { data: own } = await supabase.from("landing_pages").select("slug, name, versions, winner, ask_company, ask_message, privacy_url, workspaces(name)").eq("slug", slug).maybeSingle();
  if (!own) return null;
  const business = (own.workspaces as unknown as { name: string } | null)?.name ?? "";
  return { slug: own.slug, name: own.name, business, versions: own.versions ?? [], winner: own.winner, askCompany: own.ask_company, askMessage: own.ask_message, privacyUrl: own.privacy_url, live: false };
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await loadPage(slug);
  const first = page?.versions[0];
  return {
    title: { absolute: first ? `${first.headline} · ${page.business}` : "Page not found" },
    description: first?.subhead,
    // Pages for ads: kept out of search results.
    robots: { index: false, follow: false },
  };
}

export default async function LandingPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const page = await loadPage(slug);
  if (!page || page.versions.length === 0) notFound();

  const forced = typeof query.preview === "string" && page.versions.some((version) => version.key === query.preview) ? (query.preview as VersionKey) : null;
  const preview = forced !== null || !page.live;
  const remembered = (await cookies()).get(`mlp_${page.slug}`)?.value;
  const key = forced ?? chooseVersion(page.versions, page.winner, remembered, Math.random());
  const version = page.versions.find((item) => item.key === key) ?? page.versions[0];

  return <LandingView page={page} version={version} preview={preview} source={JSON.stringify(cleanSource(query))} />;
}
