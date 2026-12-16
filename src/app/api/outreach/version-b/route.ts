import { z } from "zod";
import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { getKnowledge } from "@/lib/data/knowledge";
import { getSettings, OutreachStoreError } from "@/lib/data/outreach";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { writeVersionB } from "@/lib/outreach/write";
import { routeContext, twinContext } from "@/lib/research/route-context";
import type { CustomerResearch } from "@/lib/research/types";
import { brandVoiceFor } from "@/lib/brand/store";

export const maxDuration = 120;

const requestSchema = z.object({
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(10).max(5000),
  audience: z.string().trim().max(300).default(""),
});

const EXAMPLE = {
  mode: "example",
  subject: "invoices paid on time",
  body: "Hi {{firstName}},\n\nMost agency owners I speak to spend Friday afternoons chasing unpaid invoices. Does that ring true at {{companyName}}?\n\nIf it does, I can show you how others stopped doing it by hand. Worth a short reply?",
  facts: { claimsUsed: [], unapproved: [] },
};

/**
 * POST /api/outreach/version-b → a second version of the first email (new
 * subject, new opening angle, same offer and rules) for an A/B test.
 * Sends nothing.
 */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Write the first email (with a subject) before asking for a version B." }, { status: 400 });
  if (!integrationStatus().ai) return Response.json(EXAMPLE);
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json(EXAMPLE);

  const workspaceId = context.workspace.id;
  let runId: string | null = null;
  try {
    const [twin, knowledge, customers, { settings }] = await Promise.all([
      twinContext(context.workspace, context.supabase),
      getKnowledge(workspaceId, context.supabase),
      latestRun<CustomerResearch>(workspaceId, "customers"),
      getSettings(context.supabase, workspaceId),
    ]);
    runId = await startRun(context.supabase, workspaceId, "outreach_emails", { versionB: true });
    const written = await writeVersionB(
      {
        company: twin.company,
        summary: twin.summary,
        buyer: twin.buyer,
        approvedClaims: twin.approvedClaims,
        voice: await brandVoiceFor(context.supabase, workspaceId),
        neverClaim: knowledge?.twin.neverClaim ?? [],
        hooks: customers?.result.hooks.map((hook) => hook.text) ?? [],
        angles: [],
        audience: parsed.data.audience,
        focus: "",
        bookingLink: settings.bookingLink,
      },
      { subject: parsed.data.subject, body: parsed.data.body },
    );
    const result = { mode: "live", subject: written.subject, body: written.body, facts: written.facts, usage: { model: written.usage.model, costUsd: written.usage.costUsd } };
    await completeRun(context.supabase, workspaceId, runId, "outreach_emails", result, written.usage);
    return Response.json(result);
  } catch (error) {
    const known = error instanceof AiError || error instanceof StoreError || error instanceof OutreachStoreError;
    const message = known ? (error as Error).message : "Writing version B failed. Try again.";
    if (!known) console.error("[outreach/version-b]", error);
    if (runId) await failRun(context.supabase, workspaceId, runId, "outreach_emails", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
