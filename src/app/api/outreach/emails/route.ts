import { z } from "zod";
import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { getKnowledge } from "@/lib/data/knowledge";
import { getSettings, OutreachStoreError } from "@/lib/data/outreach";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { sampleEmails } from "@/lib/outreach/samples";
import type { WrittenEmails } from "@/lib/outreach/types";
import { writeEmails } from "@/lib/outreach/write";
import { routeContext, twinContext } from "@/lib/research/route-context";
import type { CompetitorResearch, CustomerResearch } from "@/lib/research/types";
import { brandVoiceFor } from "@/lib/brand/store";

export const maxDuration = 120;

const requestSchema = z.object({ focus: z.string().trim().max(200).default(""), audience: z.string().trim().max(300).default("") });

/** POST /api/outreach/emails → three emails written from approved facts and customers' words. Sends nothing. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Keep the focus under 200 characters." }, { status: 400 });
  if (!integrationStatus().ai) return Response.json(sampleEmails());
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json(sampleEmails());

  const workspaceId = context.workspace.id;
  let runId: string | null = null;
  try {
    const [twin, knowledge, customers, competitors, { settings }] = await Promise.all([
      twinContext(context.workspace),
      getKnowledge(workspaceId),
      latestRun<CustomerResearch>(workspaceId, "customers"),
      latestRun<CompetitorResearch>(workspaceId, "competitors"),
      getSettings(context.supabase, workspaceId),
    ]);
    runId = await startRun(context.supabase, workspaceId, "outreach_emails", { focus: parsed.data.focus, approvedClaims: twin.approvedClaims.length });
    const { emails, facts, usage } = await writeEmails({
      company: twin.company,
      summary: twin.summary,
      buyer: twin.buyer,
      approvedClaims: twin.approvedClaims,
      voice: await brandVoiceFor(context.supabase, workspaceId),
      neverClaim: knowledge?.twin.neverClaim ?? [],
      hooks: customers?.result.hooks.map((hook) => hook.text) ?? [],
      angles: competitors?.result.anglesToOwn.map((angle) => angle.angle) ?? [],
      audience: parsed.data.audience,
      focus: parsed.data.focus,
      bookingLink: settings.bookingLink,
    });
    const result: WrittenEmails = { mode: "live", emails, facts, usage: { model: usage.model, costUsd: usage.costUsd } };
    await completeRun(context.supabase, workspaceId, runId, "outreach_emails", result, usage);
    return Response.json(result);
  } catch (error) {
    const known = error instanceof AiError || error instanceof StoreError || error instanceof OutreachStoreError;
    const message = known ? (error as Error).message : "Writing the emails failed. Try again.";
    if (!known) console.error("[outreach/emails]", error);
    if (runId) await failRun(context.supabase, workspaceId, runId, "outreach_emails", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
