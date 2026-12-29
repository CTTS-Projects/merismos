import { z } from "zod";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { StoreError } from "@/lib/data/analysis-store";
import { integrationStatus } from "@/lib/env";
import { ndjsonResponse } from "@/lib/ndjson";
import { ResearchError } from "@/lib/research/common";
import { researchCustomers } from "@/lib/research/customers";
import { finalizeCustomers } from "@/lib/research/customer-evidence";
import { buildEvidence } from "@/lib/research/evidence";
import { routeContext, twinContext } from "@/lib/research/route-context";
import { sampleCustomers } from "@/lib/research/samples";
import type { CustomerResearch } from "@/lib/research/types";

export const maxDuration = 300;

const requestSchema = z.object({
  files: z.array(z.object({ name: z.string().max(200), text: z.string().max(3_000_000) })).min(1).max(20),
  company: z.string().max(200).optional(),
});

/** POST /api/research/customers → NDJSON: groups customer evidence into themes, quotes checked. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Add at least one file or some pasted text (up to 20 files)." }, { status: 400 });

  const { items, total, sources } = buildEvidence(parsed.data.files);
  if (items.length < 5) return Response.json({ error: "Found fewer than 5 usable items. Reviews, transcripts or tickets need at least a sentence each." }, { status: 400 });

  if (!integrationStatus().ai) {
    return ndjsonResponse<CustomerResearch>(async (send) => send({ type: "result", result: sampleCustomers() }), String);
  }
  const context = await routeContext();
  if (context instanceof Response) return context;

  return ndjsonResponse<CustomerResearch>(async (send) => {
    const twin = context.saved ? await twinContext(context.workspace) : null;
    const company = twin?.company || parsed.data.company || "this company";
    const runId = context.saved ? await startRun(context.supabase, context.workspace.id, "customers", { sources, itemsTotal: total }) : null;
    try {
      send({ type: "progress", message: `Reading ${items.length}${items.length < total ? ` of ${total}` : ""} items from ${sources.length} source${sources.length === 1 ? "" : "s"}` });
      const { draft, usage } = await researchCustomers(items, { company, about: twin?.summary });
      send({ type: "progress", message: "Checking every quote against its source" });
      const result: CustomerResearch = { mode: "live", createdAt: new Date().toISOString(), saved: null, usage, ...finalizeCustomers(draft, items, total, sources) };
      if (context.saved && runId) {
        send({ type: "progress", message: "Saving" });
        await completeRun(context.supabase, context.workspace.id, runId, "customers", result, usage);
        result.saved = { runId };
      } else if (!context.saved) result.saveNote = context.note;
      send({ type: "result", result });
    } catch (error) {
      if (context.saved && runId) await failRun(context.supabase, context.workspace.id, runId, "customers", describe(error)).catch(() => {});
      throw error;
    }
  }, describe);
}

function describe(error: unknown): string {
  if (error instanceof ResearchError || error instanceof StoreError) return error.message;
  console.error("[research/customers]", error);
  return "The research failed unexpectedly. Try again.";
}
