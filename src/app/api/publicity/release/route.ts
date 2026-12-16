import { z } from "zod";
import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { publicityContext } from "@/lib/publicity/context";
import { NEWS_KINDS, PUBLICITY_LIMITS, type PressReleaseResult } from "@/lib/publicity/rules";
import { samplePressRelease } from "@/lib/publicity/samples";
import { writePressRelease } from "@/lib/publicity/write";
import { routeContext } from "@/lib/research/route-context";

export const maxDuration = 120;

const requestSchema = z.object({
  news: z.string().trim().min(10).max(PUBLICITY_LIMITS.news),
  kind: z.enum(NEWS_KINDS.map((item) => item.key) as [string, ...string[]]),
  city: z.string().trim().max(PUBLICITY_LIMITS.city).default(""),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quoteBy: z.string().trim().max(PUBLICITY_LIMITS.name + PUBLICITY_LIMITS.role).default(""),
  contact: z.string().trim().max(200).default(""),
});

/** POST /api/publicity/release → a press release from the owner's news and approved facts. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Say what the news is in a sentence or two (up to 600 characters), and pick a date." }, { status: 400 });
  const input = { ...parsed.data, kind: parsed.data.kind as PressReleaseResult["kind"] };

  if (!integrationStatus().ai) return Response.json(samplePressRelease());
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json(samplePressRelease());

  const workspaceId = context.workspace.id;
  let runId: string | null = null;
  try {
    const business = await publicityContext(context.supabase, context.workspace);
    runId = await startRun(context.supabase, workspaceId, "press_release", { kind: input.kind, approvedClaims: business.approvedClaims.length });
    const { release, usage } = await writePressRelease(business, input);
    const result: PressReleaseResult = { mode: "live", createdAt: new Date().toISOString(), saved: { runId }, usage, news: input.news, kind: input.kind, release };
    await completeRun(context.supabase, workspaceId, runId, "press_release", result, usage);
    return Response.json(result);
  } catch (error) {
    const known = error instanceof AiError || error instanceof StoreError;
    if (!known) console.error("[publicity/release]", error);
    const message = known ? error.message : "Writing the press release failed. Try again.";
    if (runId) await failRun(context.supabase, workspaceId, runId, "press_release", message).catch(() => {});
    return Response.json({ error: message }, { status: known ? 400 : 500 });
  }
}
