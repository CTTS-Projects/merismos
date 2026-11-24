import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { writePlan } from "@/lib/growth/best-seller";
import { gatherGrowth } from "@/lib/growth/gather";
import { samplePlan } from "@/lib/growth/samples";
import type { BestSellerPlan } from "@/lib/growth/types";
import { ndjsonResponse } from "@/lib/ndjson";
import { routeContext } from "@/lib/research/route-context";

export const maxDuration = 180;

/** POST /api/best-seller → NDJSON: writes the plan to become the product buyers pick, from all the evidence. */
export async function POST() {
  if (!integrationStatus().ai) return ndjsonResponse<BestSellerPlan>(async (send) => send({ type: "result", result: samplePlan() }), String);
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return ndjsonResponse<BestSellerPlan>(async (send) => send({ type: "result", result: samplePlan() }), String);

  return ndjsonResponse<BestSellerPlan>(async (send) => {
    const workspaceId = context.workspace.id;
    send({ type: "progress", message: "Gathering your research, ad results and trends" });
    const growth = await gatherGrowth(context.workspace, context.supabase);
    const runId = await startRun(context.supabase, workspaceId, "best_seller", { evidence: growth.ads.length });
    try {
      send({ type: "progress", message: "Writing your best-seller plan" });
      const { plan, usage } = await writePlan(growth);
      const result: BestSellerPlan = { mode: "live", createdAt: new Date().toISOString(), saved: { runId }, usage, ...plan };
      await completeRun(context.supabase, workspaceId, runId, "best_seller", result, usage);
      send({ type: "result", result });
    } catch (error) {
      await failRun(context.supabase, workspaceId, runId, "best_seller", describe(error)).catch(() => {});
      throw error;
    }
  }, describe);
}

function describe(error: unknown): string {
  if (error instanceof AiError || error instanceof StoreError) return error.message;
  console.error("[best-seller]", error);
  return "Writing the plan failed unexpectedly. Try again.";
}
