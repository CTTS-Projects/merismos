import { getViewer } from "@/lib/data/viewer";
import { sourceLabel } from "@/lib/pages/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** A spreadsheet cell: quoted, and never read as a formula. */
function cell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** GET /api/pages/:id/leads → every lead from one landing page, as CSV. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !viewer.workspace || !supabase) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: "Not found." }, { status: 404 });

  const { data: page } = await supabase.from("landing_pages").select("slug").eq("id", id).eq("workspace_id", viewer.workspace.id).maybeSingle();
  if (!page) return Response.json({ error: "Not found." }, { status: 404 });
  const { data, error } = await supabase
    .from("leads")
    .select("created_at, name, email, company, message, version, source")
    .eq("workspace_id", viewer.workspace.id)
    .eq("page_id", id)
    .order("created_at", { ascending: false })
    .limit(10000);
  if (error) return Response.json({ error: "Couldn't read the leads." }, { status: 500 });

  const header = ["Date", "Name", "Email", "Company", "Message", "Version", "From", "utm_source", "utm_campaign"];
  const rows = (data ?? []).map((lead) => {
    const source = (lead.source ?? {}) as Record<string, string>;
    return [lead.created_at, lead.name, lead.email, lead.company, lead.message, lead.version?.toUpperCase(), sourceLabel(source), source.utm_source, source.utm_campaign].map(cell).join(",");
  });
  return new Response(`﻿${[header.map(cell).join(","), ...rows].join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leads-${page.slug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
