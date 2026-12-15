import type { SupabaseClient } from "@supabase/supabase-js";
import { parseRules, type Area, type Mode, type RuleId, type Rules, type RunSummary } from "@/lib/agent/rules";
import { isMissingSchema } from "@/lib/data/viewer";
import { DB_UPDATE_NEEDED } from "@/lib/db-update";

/** The agent's settings and tasks, per workspace (migration 0008). */

export class AgentStoreError extends Error {}

function fail(error: { message: string; code?: string }, action: string): never {
  if (isMissingSchema(error) || error.code === "23514") throw new AgentStoreError(DB_UPDATE_NEEDED);
  throw new AgentStoreError(`Couldn't ${action}: ${error.message}`);
}

export type TaskStatus = "waiting" | "done" | "dismissed" | "failed";

export type AgentTask = {
  id: string;
  area: Area;
  kind: string;
  status: TaskStatus;
  title: string;
  reason: string;
  detail: Record<string, unknown>;
  key: string;
  dueAt: string | null;
  auto: boolean;
  result: string | null;
  createdAt: string;
  decidedAt: string | null;
};

type TaskRow = { id: string; area: Area; kind: string; status: TaskStatus; title: string; reason: string; detail: Record<string, unknown> | null; key: string; due_at: string | null; auto: boolean; result: string | null; created_at: string; decided_at: string | null };

const TASK_COLUMNS = "id, area, kind, status, title, reason, detail, key, due_at, auto, result, created_at, decided_at";

function toTask(row: TaskRow): AgentTask {
  return { id: row.id, area: row.area, kind: row.kind, status: row.status, title: row.title, reason: row.reason, detail: row.detail ?? {}, key: row.key, dueAt: row.due_at, auto: row.auto, result: row.result, createdAt: row.created_at, decidedAt: row.decided_at };
}

export type AgentState = { enabled: boolean; rules: Rules; lastRunAt: string | null; lastRun: RunSummary | null; setupNeeded: boolean };

export async function getAgentState(supabase: SupabaseClient, workspaceId: string): Promise<AgentState> {
  const { data, error } = await supabase.from("agent_settings").select("enabled, rules, last_run_at, last_run").eq("workspace_id", workspaceId).maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return { enabled: false, rules: parseRules(null), lastRunAt: null, lastRun: null, setupNeeded: true };
    fail(error, "load the agent");
  }
  const lastRun = data?.last_run && typeof data.last_run === "object" && "at" in data.last_run ? (data.last_run as RunSummary) : null;
  return { enabled: data?.enabled ?? true, rules: parseRules(data?.rules), lastRunAt: (data?.last_run_at as string | null) ?? null, lastRun, setupNeeded: false };
}

export async function saveAgentSettings(supabase: SupabaseClient, workspaceId: string, values: { enabled?: boolean; rule?: { id: RuleId; mode: Mode } }): Promise<void> {
  const current = await getAgentState(supabase, workspaceId);
  if (current.setupNeeded) throw new AgentStoreError(DB_UPDATE_NEEDED);
  const row: Record<string, unknown> = { workspace_id: workspaceId, updated_at: new Date().toISOString() };
  if (values.enabled !== undefined) row.enabled = values.enabled;
  row.rules = values.rule ? { ...current.rules, [values.rule.id]: values.rule.mode } : current.rules;
  const { error } = await supabase.from("agent_settings").upsert(row, { onConflict: "workspace_id" });
  if (error) fail(error, "save the agent's settings");
}

/**
 * Takes this workspace's turn, so two runs (the schedule and a visit) never
 * work on the same replies at once. False when another run holds it.
 */
export async function claimRun(supabase: SupabaseClient, workspaceId: string, seconds = 280): Promise<boolean> {
  const { error: seedError } = await supabase.from("agent_settings").upsert({ workspace_id: workspaceId }, { onConflict: "workspace_id", ignoreDuplicates: true });
  if (seedError) fail(seedError, "start the agent");
  const now = new Date();
  const { data, error } = await supabase
    .from("agent_settings")
    .update({ running_until: new Date(now.getTime() + seconds * 1000).toISOString() })
    .eq("workspace_id", workspaceId)
    .or(`running_until.is.null,running_until.lt."${now.toISOString()}"`)
    .select("workspace_id");
  if (error) fail(error, "start the agent");
  return (data ?? []).length > 0;
}

export async function finishRun(supabase: SupabaseClient, workspaceId: string, summary: RunSummary): Promise<void> {
  await supabase.from("agent_settings").update({ running_until: null, last_run_at: summary.at, last_run: summary }).eq("workspace_id", workspaceId);
}

/** Gives the turn back without recording a run (replies were read by hand). */
export async function releaseRun(supabase: SupabaseClient, workspaceId: string): Promise<void> {
  await supabase.from("agent_settings").update({ running_until: null }).eq("workspace_id", workspaceId);
}

export async function listTasks(supabase: SupabaseClient, workspaceId: string, options: { status?: TaskStatus | TaskStatus[]; kind?: string; dueBy?: string; limit?: number } = {}): Promise<AgentTask[]> {
  let query = supabase.from("agent_tasks").select(TASK_COLUMNS).eq("workspace_id", workspaceId);
  if (options.status) query = Array.isArray(options.status) ? query.in("status", options.status) : query.eq("status", options.status);
  if (options.kind) query = query.eq("kind", options.kind);
  if (options.dueBy) query = query.lte("due_at", options.dueBy);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(options.limit ?? 50);
  if (error) {
    if (isMissingSchema(error)) return [];
    fail(error, "load the agent's tasks");
  }
  return ((data ?? []) as TaskRow[]).map(toTask);
}

export async function getTask(supabase: SupabaseClient, workspaceId: string, id: string): Promise<AgentTask | null> {
  const { data, error } = await supabase.from("agent_tasks").select(TASK_COLUMNS).eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  if (error) fail(error, "load the task");
  return data ? toTask(data as TaskRow) : null;
}

/** The open task with this key, if any. */
export async function openTask(supabase: SupabaseClient, workspaceId: string, key: string): Promise<AgentTask | null> {
  const { data, error } = await supabase.from("agent_tasks").select(TASK_COLUMNS).eq("workspace_id", workspaceId).eq("key", key).eq("status", "waiting").maybeSingle();
  if (error) fail(error, "load the task");
  return data ? toTask(data as TaskRow) : null;
}

/** The last time this exact thing was decided (done, dismissed or failed). */
export async function lastDecided(supabase: SupabaseClient, workspaceId: string, key: string): Promise<AgentTask | null> {
  const { data, error } = await supabase.from("agent_tasks").select(TASK_COLUMNS).eq("workspace_id", workspaceId).eq("key", key).neq("status", "waiting").order("decided_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  if (error) fail(error, "load the task");
  return data ? toTask(data as TaskRow) : null;
}

export type NewTask = { area: Area; kind: string; title: string; reason?: string; detail?: Record<string, unknown>; key: string; dueAt?: string | null; status?: TaskStatus; auto?: boolean; result?: string | null };

/** Adds a task. Returns null when the same thing is already waiting (one open task per key). */
export async function createTask(supabase: SupabaseClient, workspaceId: string, task: NewTask): Promise<string | null> {
  const status = task.status ?? "waiting";
  const { data, error } = await supabase
    .from("agent_tasks")
    .insert({
      workspace_id: workspaceId,
      area: task.area,
      kind: task.kind,
      status,
      title: task.title.slice(0, 300),
      reason: (task.reason ?? "").slice(0, 2000),
      detail: task.detail ?? {},
      key: task.key.slice(0, 300),
      due_at: task.dueAt ?? null,
      auto: task.auto ?? false,
      result: task.result?.slice(0, 1000) ?? null,
      decided_at: status === "waiting" ? null : new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return null;
    fail(error, "save the task");
  }
  return data.id as string;
}

export async function updateTask(supabase: SupabaseClient, workspaceId: string, id: string, values: { status?: TaskStatus; result?: string | null; detail?: Record<string, unknown>; decidedBy?: string | null; title?: string; auto?: boolean }): Promise<void> {
  const row: Record<string, unknown> = {};
  if (values.auto !== undefined) row.auto = values.auto;
  if (values.status) {
    row.status = values.status;
    if (values.status !== "waiting") row.decided_at = new Date().toISOString();
  }
  if (values.result !== undefined) row.result = values.result?.slice(0, 1000) ?? null;
  if (values.detail) row.detail = values.detail;
  if (values.title) row.title = values.title.slice(0, 300);
  if (values.decidedBy) row.decided_by = values.decidedBy;
  const { error } = await supabase.from("agent_tasks").update(row).eq("workspace_id", workspaceId).eq("id", id);
  if (error) fail(error, "update the task");
}

/** Closes the open task with this key, if there is one (it was handled elsewhere). */
export async function closeTask(supabase: SupabaseClient, workspaceId: string, key: string, status: TaskStatus, result: string): Promise<void> {
  await supabase.from("agent_tasks").update({ status, result: result.slice(0, 1000), decided_at: new Date().toISOString() }).eq("workspace_id", workspaceId).eq("key", key).eq("status", "waiting");
}

/** A change made on the Ads page answers any open agent task about the same campaign. */
export async function closeAdTasks(supabase: SupabaseClient, workspaceId: string, platform: string, campaignId: string, kind: string): Promise<void> {
  await closeTask(supabase, workspaceId, `ads:${kind}:${platform}:${campaignId}`, "done", "Done on the Ads page.").catch(() => {});
}

/** Closes open reply tasks for one person (they booked a meeting, or asked to stop). */
export async function closeTasksFor(supabase: SupabaseClient, workspaceId: string, email: string, status: TaskStatus, result: string): Promise<void> {
  await supabase
    .from("agent_tasks")
    .update({ status, result: result.slice(0, 1000), decided_at: new Date().toISOString() })
    .eq("workspace_id", workspaceId)
    .eq("status", "waiting")
    .eq("area", "outreach")
    .eq("detail->>from", email);
}

/** How many things of these kinds the agent did on its own since a time. */
export async function countAutoSince(supabase: SupabaseClient, workspaceId: string, kinds: string[], since: string): Promise<number> {
  const { count, error } = await supabase.from("agent_tasks").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).eq("auto", true).eq("status", "done").in("kind", kinds).gte("decided_at", since);
  if (error) fail(error, "count the agent's work");
  return count ?? 0;
}

export async function waitingCount(supabase: SupabaseClient, workspaceId: string): Promise<number> {
  const { count, error } = await supabase
    .from("agent_tasks")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .eq("status", "waiting")
    .or(`due_at.is.null,due_at.lte."${new Date().toISOString()}"`);
  if (error) return 0;
  return count ?? 0;
}
