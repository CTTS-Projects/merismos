import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EMPTY_PROGRESS, type Progress } from "@/lib/steps";

/** Which guided steps this workspace has finished, once per request. */
export const getProgress = cache(async (workspaceId: string | null): Promise<Progress> => {
  if (!workspaceId) return EMPTY_PROGRESS;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return EMPTY_PROGRESS;

  const [twin, runs] = await Promise.all([
    supabase.from("business_twins").select("status").eq("workspace_id", workspaceId).neq("status", "superseded").order("version", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("research_runs").select("kind").eq("workspace_id", workspaceId).eq("status", "complete").limit(500),
  ]);
  const kinds = new Set((runs.data ?? []).map((row) => row.kind as string));
  const status = twin.data?.status as string | undefined;
  return {
    business: status === "approved" ? "done" : status === "draft" ? "started" : "todo",
    customers: kinds.has("customers") ? "done" : "todo",
    competitors: kinds.has("competitors") ? "done" : "todo",
    visibility: kinds.has("visibility") ? "done" : "todo",
    tracking: kinds.has("tracking") ? "done" : "todo",
    report: kinds.has("report") ? "done" : "todo",
  };
});
