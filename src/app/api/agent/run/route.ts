import { revalidatePath } from "next/cache";
import { runAgent } from "@/lib/agent/run";
import { AgentStoreError } from "@/lib/data/agent";
import { routeContext } from "@/lib/research/route-context";

export const maxDuration = 300;

/**
 * POST /api/agent/run → runs the agent for your workspace now: replies,
 * campaign health, meetings, due follow-ups and ads, by your rules. The same
 * work it does every morning and afternoon on its own.
 */
export async function POST() {
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: "Sign in to run the agent." }, { status: 401 });
  try {
    const outcome = await runAgent(context.supabase, context.workspace, { trigger: "manual" });
    if (!outcome.ran) {
      const why = { off: "The agent is stopped. Turn it on first.", busy: "The agent is already running. Give it a minute.", setup: "The database needs an update before the agent can run. Redeploy to apply it." }[outcome.why];
      return Response.json({ error: why }, { status: 409 });
    }
    revalidatePath("/agent");
    return Response.json({ summary: outcome.summary });
  } catch (error) {
    const known = error instanceof AgentStoreError;
    if (!known) console.error("[agent/run]", error);
    return Response.json({ error: known ? error.message : "The agent couldn't run. Try again." }, { status: 502 });
  }
}
