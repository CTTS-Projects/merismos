import type { SupabaseClient } from "@supabase/supabase-js";
import type { CustomerResearch, ResearchKind, Usage } from "@/lib/research/types";
import { filterSavedCustomerEvidence } from "@/lib/research/customer-evidence";
import { createSupabaseServerClient, type SupabaseServerClient } from "@/lib/supabase/server";
import { isMissingSchema } from "@/lib/data/viewer";
import { StoreError } from "@/lib/data/analysis-store";

/** Research runs per workspace per day, across every tool: protects your API credit. */
export const DAILY_RESEARCH_LIMIT = 40;

function fail(error: { message: string; code?: string } | null, action: string): never {
  if (isMissingSchema(error)) throw new StoreError("The Phase 2 tables aren't set up yet. Run `npm run db:migrate`.");
  throw new StoreError(`Couldn't ${action}: ${error?.message ?? "unknown error"}`);
}

export async function startRun(supabase: SupabaseServerClient, workspaceId: string, kind: ResearchKind, input: object): Promise<string> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await supabase
    .from("research_runs")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .gte("created_at", since);
  if (countError) fail(countError, "check today's usage");
  if ((count ?? 0) >= DAILY_RESEARCH_LIMIT) {
    throw new StoreError(`This workspace has reached ${DAILY_RESEARCH_LIMIT} research runs today. Try again tomorrow.`);
  }
  const { data, error } = await supabase.from("research_runs").insert({ workspace_id: workspaceId, kind, input, status: "running" }).select("id").single();
  if (error) fail(error, "record the run");
  return data.id as string;
}

export async function completeRun(supabase: SupabaseServerClient, workspaceId: string, runId: string, kind: ResearchKind, result: object, usage?: Usage) {
  const { error } = await supabase
    .from("research_runs")
    .update({
      status: "complete",
      result,
      model: usage?.model ?? null,
      input_tokens: usage?.inputTokens ?? 0,
      output_tokens: usage?.outputTokens ?? 0,
      cost_usd: usage?.costUsd ?? 0,
      finished_at: new Date().toISOString(),
    })
    .eq("id", runId);
  if (error) fail(error, "save the result");
  await supabase.from("audit_events").insert({
    workspace_id: workspaceId,
    action: `research.${kind}.completed`,
    subject_type: "research_run",
    subject_id: runId,
    detail: { cost_usd: usage?.costUsd ?? 0 },
  });
}

export async function failRun(supabase: SupabaseServerClient, workspaceId: string, runId: string, kind: ResearchKind, message: string) {
  await supabase.from("research_runs").update({ status: "failed", error: message, finished_at: new Date().toISOString() }).eq("id", runId);
  await supabase.from("audit_events").insert({
    workspace_id: workspaceId,
    action: `research.${kind}.failed`,
    subject_type: "research_run",
    subject_id: runId,
    detail: { error: message },
  });
}

export type StoredRun<T> = { id: string; createdAt: string; result: T };

/** The newest completed runs of one kind, newest first. Null when the tables aren't there yet. */
export async function recentRuns<T>(workspaceId: string, kind: ResearchKind, limit = 1, client?: SupabaseClient): Promise<StoredRun<T>[] | null> {
  const supabase = client ?? (await createSupabaseServerClient());
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("research_runs")
    .select("id, created_at, result")
    .eq("workspace_id", workspaceId)
    .eq("kind", kind)
    .eq("status", "complete")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return null;
  return (data ?? []).map((row) => ({
    id: row.id as string,
    createdAt: row.created_at as string,
    result: (kind === "customers" && row.result ? filterSavedCustomerEvidence(row.result as CustomerResearch) : row.result) as T,
  }));
}

export async function latestRun<T>(workspaceId: string, kind: ResearchKind, client?: SupabaseClient): Promise<StoredRun<T> | null> {
  return (await recentRuns<T>(workspaceId, kind, 1, client))?.[0] ?? null;
}

export type InputKind = "competitors" | "questions";

export async function getInputs(workspaceId: string, kind: InputKind): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase.from("workspace_inputs").select("items").eq("workspace_id", workspaceId).eq("kind", kind).maybeSingle();
  return Array.isArray(data?.items) ? (data.items as unknown[]).filter((item): item is string => typeof item === "string") : [];
}

export async function saveInputs(supabase: SupabaseServerClient, workspaceId: string, kind: InputKind, items: string[]) {
  const { error } = await supabase
    .from("workspace_inputs")
    .upsert({ workspace_id: workspaceId, kind, items, updated_at: new Date().toISOString() }, { onConflict: "workspace_id,kind" });
  if (error) fail(error, `save the ${kind} list`);
}
