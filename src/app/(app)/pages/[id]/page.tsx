import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { PageEditor } from "@/components/pages/page-editor";
import { getViewer } from "@/lib/data/viewer";
import { compareVersions } from "@/lib/pages/rules";
import { getPage, publicUrl } from "@/lib/pages/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Landing page" };

export default async function PageDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const found = workspace && supabase ? await getPage(supabase, workspace.id, id) : null;
  if (!found) notFound();
  const { page, leads, leadCount } = found;
  const verdict = compareVersions(page.stats.a, page.versions.length === 2 ? page.stats.b : null);

  return (
    <div className="page pages-page">
      <Link href="/pages" className="back-link"><Icon name="arrowLeft" size={16} />All landing pages</Link>
      <PageEditor page={page} url={publicUrl(page.slug)} verdict={verdict} leads={leads} leadCount={leadCount} />
    </div>
  );
}
