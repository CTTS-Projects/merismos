import { z } from "zod";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { StoreError } from "@/lib/data/analysis-store";
import { normalizeWebsiteUrl } from "@/lib/analysis/url-safety";
import { ResearchError } from "@/lib/research/claude";
import { routeContext } from "@/lib/research/route-context";
import { checkTracking } from "@/lib/research/tracking";
import type { TrackingResult } from "@/lib/research/types";

export const maxDuration = 120;

const requestSchema = z.object({ url: z.string().max(2048) });

/** POST /api/research/tracking → TrackingResult. No AI involved, so it works without a Claude key. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  const home = parsed.success ? normalizeWebsiteUrl(parsed.data.url) : null;
  if (!home) return Response.json({ error: "Enter a valid website, such as acme.com." }, { status: 400 });

  const context = await routeContext();
  if (context instanceof Response) return context;
  const runId = context.saved ? await startRun(context.supabase, context.workspace.id, "tracking", { url: home.toString() }).catch((error: unknown) => error) : null;
  if (runId instanceof Error) return Response.json({ error: runId.message }, { status: 429 });

  try {
    const checked = await checkTracking(home);
    const result: TrackingResult = { mode: "live", createdAt: new Date().toISOString(), saved: null, ...checked };
    if (context.saved && typeof runId === "string") {
      await completeRun(context.supabase, context.workspace.id, runId, "tracking", result);
      result.saved = { runId };
    } else if (!context.saved) result.saveNote = context.note;
    return Response.json(result);
  } catch (error) {
    const message = error instanceof ResearchError || error instanceof StoreError ? error.message : "The check failed unexpectedly. Try again.";
    if (!(error instanceof ResearchError || error instanceof StoreError)) console.error("[research/tracking]", error);
    if (context.saved && typeof runId === "string") await failRun(context.supabase, context.workspace.id, runId, "tracking", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
