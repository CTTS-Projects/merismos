import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { SeoSetView } from "@/components/seo/seo-set-view";
import { googleApp } from "@/lib/ads/google";
import { getConnection } from "@/lib/data/connections";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { gateRows } from "@/lib/seo/rules";
import { getSeoSet } from "@/lib/seo/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "SEO pages" };

type Params = Promise<{ id: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SeoSetPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const viewer = await getViewer();
  if (viewer.mode !== "live" || !viewer.workspace) redirect("/pages/seo");
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/pages/seo");
  const found = await getSeoSet(supabase, viewer.workspace.id, id);
  if (!found) notFound();
  const connection = await getConnection(supabase, viewer.workspace.id, "search_console").catch(() => null);
  const searchConsole = connection?.connection ? { connected: true, expired: connection.connection.status === "expired", sites: connection.connection.accounts } : { connected: false, expired: false, sites: [] };
  const { rows, ...set } = found.set;
  const error = typeof query.sc_error === "string" ? query.sc_error.slice(0, 300) : null;
  return (
    <div className="page pages-page seo-set-page">
      <Link href="/pages/seo" className="back-link"><Icon name="arrowLeft" size={15} />SEO pages</Link>
      <PageHeader title={set.name} description="Check the rows, write and approve the pages, put them on your website, then watch them in Google." />
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {query.sc === "connected" ? <p className="form-success" role="status">Search Console is connected.</p> : null}
      <SeoSetView set={set} pages={found.pages} verdicts={gateRows(rows, set.pattern)} live={integrationStatus().ai} searchConsole={searchConsole} googleReady={Boolean(googleApp())} now={new Date().toISOString()} />
    </div>
  );
}
