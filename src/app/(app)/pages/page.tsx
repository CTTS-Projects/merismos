import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { PageHeader, StatusPill } from "@/components/primitives";
import { NewPage } from "@/components/pages/new-page";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { compareVersions } from "@/lib/pages/rules";
import { listPages, publicUrl } from "@/lib/pages/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Landing pages" };

const STATUS = { live: { label: "Live", tone: "accent" }, draft: { label: "Draft", tone: "neutral" }, paused: { label: "Off", tone: "neutral" } } as const;

export default async function PagesPage() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const pages = workspace && supabase ? await listPages(supabase, workspace.id) : null;

  return (
    <div className="page pages-page">
      <PageHeader title="Landing pages" description="A page for your ads with a form for leads. Test two versions to see which brings more." />
      <NewPage live={integrationStatus().ai} signedIn={Boolean(workspace)} ready={pages !== null} />
      {workspace ? (
        <Link href="/pages/follow-up" className="card follow-link">
          <span><strong>Follow-up emails</strong><small>Short emails to new leads until they become a customer, and proof they work: 1 in 10 leads get none.</small></span>
          <Icon name="chevronRight" size={18} />
        </Link>
      ) : null}
      {workspace ? (
        <Link href="/pages/seo" className="card follow-link">
          <span><strong>SEO pages</strong><small>One useful page for each row of your own data, e.g. each industry or city you serve, checked so none is a copy, then watched in Google.</small></span>
          <Icon name="chevronRight" size={18} />
        </Link>
      ) : null}

      {pages && pages.length ? (
        <section className="card">
          <div className="card-header"><div><h2>Your pages</h2></div></div>
          <ul className="page-rows">
            {pages.map((page) => {
              const views = page.stats.a.views + page.stats.b.views;
              const leads = page.stats.a.leads + page.stats.b.leads;
              const twoVersions = page.versions.length === 2 && !page.winner;
              const verdict = twoVersions ? compareVersions(page.stats.a, page.stats.b) : null;
              const status = STATUS[page.status];
              return (
                <li key={page.id} className="page-row">
                  <div className="page-row-main">
                    <Link href={`/pages/${page.id}`} className="page-row-name">{page.name}</Link>
                    <small>{publicUrl(page.slug).replace(/^https?:\/\//, "")}</small>
                  </div>
                  <div className="page-row-numbers">
                    <span><strong>{views.toLocaleString("en-US")}</strong> visitors</span>
                    <span><strong>{leads.toLocaleString("en-US")}</strong> leads</span>
                    {verdict?.state === "winner" ? <StatusPill label={`Version ${verdict.leader!.toUpperCase()} is winning`} tone="accent" /> : twoVersions ? <span className="muted">A/B test running</span> : null}
                  </div>
                  <StatusPill label={status.label} tone={status.tone} />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
