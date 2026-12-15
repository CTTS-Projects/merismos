import { z } from "zod";
import { AiError, type Usage } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { getKnowledge } from "@/lib/data/knowledge";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { routeContext, twinContext } from "@/lib/research/route-context";
import { gatePage, gateRows, pageText, type SeoContent } from "@/lib/seo/rules";
import { getSeoSet } from "@/lib/seo/store";
import { addUsage, writeSeoPages } from "@/lib/seo/write";

export const maxDuration = 300;

const BATCH = 6;
const PER_CALL = 3;
const requestSchema = z.object({ retry: z.string().regex(/^[a-z0-9-]{2,80}$/).optional() });

/**
 * POST /api/seo/<id>/write → writes the next few pages of a set (or one page
 * again), checks each, and saves them as drafts. The page calls it until
 * nothing is left.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "That page isn't in this set." }, { status: 400 });
  if (!integrationStatus().ai) return Response.json({ error: "Add your AI key first." }, { status: 400 });
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: "Sign in to write pages." }, { status: 401 });
  const { supabase, workspace } = context;
  const found = await getSeoSet(supabase, workspace.id, id);
  if (!found) return Response.json({ error: "That set isn't in this business." }, { status: 404 });
  const { set, pages } = found;

  const verdicts = gateRows(set.rows, set.pattern);
  const existing = new Map(pages.map((page) => [page.slug, page]));
  const ready = verdicts.map((verdict, index) => ({ verdict, row: set.rows[index] })).filter(({ verdict }) => verdict.ok);
  const pending = ready.filter(({ verdict }) => !existing.has(verdict.slug));
  const batch = parsed.data.retry ? ready.filter(({ verdict }) => verdict.slug === parsed.data.retry) : pending.slice(0, BATCH);
  if (parsed.data.retry && batch.length === 0) return Response.json({ error: "That row doesn't pass the checks, so it can't be written." }, { status: 400 });
  if (parsed.data.retry && existing.get(parsed.data.retry)?.status === "approved") return Response.json({ error: "Move it back to draft before writing it again." }, { status: 400 });
  if (batch.length === 0) return Response.json({ written: 0, blocked: 0, failed: 0, remaining: 0 });

  const [twin, knowledge] = await Promise.all([twinContext(workspace), getKnowledge(workspace.id)]);
  let runId: string | null = null;
  try {
    runId = await startRun(supabase, workspace.id, "seo_pages", { setId: set.id, rows: batch.length });
    const chunks: (typeof batch)[] = [];
    for (let i = 0; i < batch.length; i += PER_CALL) chunks.push(batch.slice(i, i + PER_CALL));
    const writeContext = { company: twin.company, summary: twin.summary, buyer: twin.buyer, approvedClaims: twin.approvedClaims, neverClaim: knowledge?.twin.neverClaim ?? [], pattern: set.pattern };
    const settled = await Promise.allSettled(chunks.map((chunk) => writeSeoPages(writeContext, chunk.map(({ row }) => row))));
    let usage: Usage | null = null;
    const written = new Map<string, SeoContent>();
    for (const result of settled) {
      if (result.status === "rejected") continue;
      usage = addUsage(usage, result.value.usage);
      for (const [key, content] of result.value.pages) written.set(key, content);
    }
    if (written.size === 0) {
      const reason = settled.find((result): result is PromiseRejectedResult => result.status === "rejected")?.reason;
      throw reason instanceof Error ? reason : new Error("NO_PAGES");
    }

    // Compare every page with the rest of the set, including the ones just written.
    const others = pages.filter((page) => page.status !== "blocked").map((page) => ({ slug: page.slug, title: page.content.title, text: pageText(page.content) }));
    const now = new Date().toISOString();
    const rows: object[] = [];
    let blocked = 0;
    for (const { verdict, row } of batch) {
      const content = written.get(row.key);
      if (!content) continue;
      const problem = gatePage(content, row, set.pattern, others.filter((other) => other.slug !== verdict.slug));
      if (problem) blocked++;
      else others.push({ slug: verdict.slug, title: content.title, text: pageText(content) });
      rows.push({ set_id: set.id, workspace_id: workspace.id, slug: verdict.slug, row_key: row.key.slice(0, 400), content, status: problem ? "blocked" : "draft", problem, updated_at: now });
    }
    const { error } = await supabase.from("seo_pages").upsert(rows, { onConflict: "set_id,slug" });
    if (error) throw new StoreError("Couldn't save the pages. Try again.");
    await completeRun(supabase, workspace.id, runId, "seo_pages", { setId: set.id, written: rows.length, blocked }, usage ?? undefined);
    const remaining = parsed.data.retry ? pending.length : Math.max(0, pending.length - rows.length);
    return Response.json({ written: rows.length, blocked, failed: batch.length - rows.length, remaining, cost: usage?.costUsd ?? 0 });
  } catch (error) {
    const known = error instanceof AiError || error instanceof StoreError;
    const message = known ? error.message : "Writing the pages failed. Try again.";
    if (!known) console.error("[seo/write]", error);
    if (runId) await failRun(supabase, workspace.id, runId, "seo_pages", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
