import { getViewer } from "@/lib/data/viewer";
import { exportCsv, pageUrl, sitemapXml, slugify } from "@/lib/seo/rules";
import { getSeoSet } from "@/lib/seo/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** GET /api/seo/<id>/export?file=csv|sitemap → the approved pages, ready for the owner's website. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const file = new URL(request.url).searchParams.get("file");
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return Response.json({ error: "Sign in first." }, { status: 401 });
  const found = await getSeoSet(supabase, viewer.workspace.id, id);
  if (!found) return Response.json({ error: "That set isn't in this business." }, { status: 404 });
  const approved = found.pages.filter((page) => page.status === "approved");
  if (approved.length === 0) return Response.json({ error: "Approve some pages first." }, { status: 400 });
  const name = slugify(found.set.name) || "seo-pages";
  const headers = (type: string, filename: string) => ({ "content-type": type, "content-disposition": `attachment; filename="${filename}"`, "cache-control": "private, no-store" });

  if (file === "sitemap") {
    if (!found.set.baseUrl) return Response.json({ error: "Add the address the pages will live at first." }, { status: 400 });
    const base = found.set.baseUrl;
    return new Response(sitemapXml(approved.map((page) => pageUrl(base, page.slug)), new Date().toISOString().slice(0, 10)), { headers: headers("application/xml; charset=utf-8", `${name}-sitemap.xml`) });
  }
  return new Response(exportCsv(approved.map((page) => ({ slug: page.slug, content: page.content })), found.set.baseUrl), { headers: headers("text/csv; charset=utf-8", `${name}.csv`) });
}
