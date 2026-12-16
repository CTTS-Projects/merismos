import { AiError } from "@/lib/ai";
import { readBrandFromWebsite } from "@/lib/brand/read";
import { writeBrandVoice } from "@/lib/brand/voice";
import { StoreError } from "@/lib/data/analysis-store";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { routeContext, twinContext } from "@/lib/research/route-context";
import type { CustomerResearch } from "@/lib/research/types";

export const maxDuration = 120;

/** POST /api/brand/voice → a tone of voice from the website and customers' words. The owner edits it, then saves. */
export async function POST() {
  if (!integrationStatus().ai) return Response.json({ error: "Add your AI key first." }, { status: 503 });
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: "Sign in first." }, { status: 401 });
  const workspaceId = context.workspace.id;
  const domain = context.workspace.domain;

  const [twin, customers, site] = await Promise.all([
    twinContext(context.workspace),
    latestRun<CustomerResearch>(workspaceId, "customers"),
    // The website is a help, not a must: a business without one still gets a voice.
    domain ? readBrandFromWebsite(new URL(/^https?:\/\//.test(domain) ? domain : `https://${domain}`)).catch(() => null) : Promise.resolve(null),
  ]);

  let runId: string | null = null;
  try {
    runId = await startRun(context.supabase, workspaceId, "brand_voice", { website: Boolean(site) });
    const { voice, usage } = await writeBrandVoice({
      company: twin.company,
      summary: twin.summary,
      buyer: twin.buyer,
      websiteText: site?.text ?? "",
      hooks: customers?.result.hooks.map((hook) => hook.text) ?? [],
      approvedClaims: twin.approvedClaims,
    });
    const result = { mode: "live" as const, createdAt: new Date().toISOString(), saved: { runId }, usage: { model: usage.model, costUsd: usage.costUsd }, voice };
    await completeRun(context.supabase, workspaceId, runId, "brand_voice", result, usage);
    return Response.json(result);
  } catch (error) {
    const known = error instanceof AiError || error instanceof StoreError;
    if (!known) console.error("[brand/voice]", error);
    const message = known ? error.message : "Writing your tone of voice failed. Try again.";
    if (runId) await failRun(context.supabase, workspaceId, runId, "brand_voice", message).catch(() => {});
    return Response.json({ error: message }, { status: known ? 400 : 500 });
  }
}
