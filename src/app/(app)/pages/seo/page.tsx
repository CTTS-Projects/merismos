import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { PageHeader, StatusPill } from "@/components/primitives";
import { NewSeoSet } from "@/components/seo/new-seo-set";
import { getViewer } from "@/lib/data/viewer";
import { listSeoSets } from "@/lib/seo/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "SEO pages" };

type Params = Promise<Record<string, string | string[] | undefined>>;

export default async function SeoPagesPage({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const supabase = workspace ? await createSupabaseServerClient() : null;
  const sets = workspace && supabase ? await listSeoSets(supabase, workspace.id) : null;
  const error = typeof params.sc_error === "string" ? params.sc_error.slice(0, 300) : null;
  return (
    <div className="page pages-page">
      <Link href="/pages" className="back-link"><Icon name="arrowLeft" size={15} />Landing pages</Link>
      <PageHeader title="SEO pages" description="One useful page for each row of your own data, checked so none is a copy, then watched in Google for 60 days." />
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {params.sc === "connected" ? <p className="form-success" role="status">Search Console is connected.</p> : null}
      {sets && sets.length ? (
        <section className="card">
          <div className="card-header"><div><h2>Your sets</h2></div></div>
          <ul className="page-rows">
            {sets.map((set) => (
              <li key={set.id} className="page-row">
                <div className="page-row-main">
                  <Link href={`/pages/seo/${set.id}`}><strong>{set.name}</strong></Link>
                  <small>{set.pattern} · {set.rows.length} rows · {set.counts.approved} approved, {set.counts.draft} drafts{set.counts.blocked ? `, ${set.counts.blocked} blocked` : ""}</small>
                </div>
                <StatusPill label={set.publishedAt ? "Live" : "Not live"} tone={set.publishedAt ? "accent" : "neutral"} />
                <Link href={`/pages/seo/${set.id}`} className="button button-small">Open</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <NewSeoSet signedIn={Boolean(workspace)} ready={sets !== null || !workspace} />
    </div>
  );
}
