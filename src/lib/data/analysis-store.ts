import { createHash } from "node:crypto";
import type { ReadPage } from "@/lib/analysis/reader";
import type { AnalysisResult } from "@/lib/analysis/types";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import { chooseBusiness } from "@/lib/business";
import { isMissingSchema, loadBusinesses } from "@/lib/data/viewer";

/** Analyses per workspace per day: protects your AI and Firecrawl credit. */
export const DAILY_ANALYSIS_LIMIT = 25;

export class StoreError extends Error {}

function fail(error: { message: string; code?: string } | null, action: string): never {
  if (isMissingSchema(error)) throw new StoreError("The database isn't set up yet. Run `npm run db:migrate` (see .env.example).");
  throw new StoreError(`Couldn't ${action}: ${error?.message ?? "unknown error"}`);
}

/**
 * The business being worked in (the one picked last, else the first), creating
 * one named after the domain if the person has none. A business without a
 * website has no domain; its workspace is named after the business.
 */
export async function ensureWorkspace(supabase: SupabaseServerClient, userId: string, created: { name: string; domain: string | null }, picked?: string): Promise<string> {
  const { businesses, error } = await loadBusinesses(supabase, userId);
  if (error) fail(error, "load your workspace");
  const current = chooseBusiness(businesses, picked);
  if (current) return current.id;

  const made = await supabase.rpc("create_workspace", { p_name: created.name, p_domain: created.domain });
  if (made.error) fail(made.error, "create your workspace");
  return made.data as string;
}

export async function startAnalysis(supabase: SupabaseServerClient, workspaceId: string, url: string): Promise<string> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await supabase
    .from("analyses")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .gte("created_at", since);
  if (countError) fail(countError, "check today's usage");
  if ((count ?? 0) >= DAILY_ANALYSIS_LIMIT) {
    throw new StoreError(`This workspace has reached ${DAILY_ANALYSIS_LIMIT} analyses today. Try again tomorrow.`);
  }

  const { data, error } = await supabase
    .from("analyses")
    .insert({ workspace_id: workspaceId, url, status: "running" })
    .select("id")
    .single();
  if (error) fail(error, "record the analysis");
  return data.id as string;
}

export async function failAnalysis(supabase: SupabaseServerClient, workspaceId: string, analysisId: string, message: string) {
  await supabase.from("analyses").update({ status: "failed", error: message, finished_at: new Date().toISOString() }).eq("id", analysisId);
  await supabase.from("audit_events").insert({
    workspace_id: workspaceId,
    action: "analysis.failed",
    subject_type: "analysis",
    subject_id: analysisId,
    detail: { error: message },
  });
}

/**
 * Saves the pages read, a new draft Business Twin version, its claims and
 * segments, and closes the analysis record. Returns the new twin's id.
 */
export async function completeAnalysis(
  supabase: SupabaseServerClient,
  workspaceId: string,
  analysisId: string,
  pages: ReadPage[],
  result: Omit<AnalysisResult, "saved">,
): Promise<string> {
  const sourceRows = pages.map((page) => ({
    workspace_id: workspaceId,
    analysis_id: analysisId,
    url: page.url,
    title: page.title,
    content: page.text,
    content_hash: createHash("sha256").update(page.text).digest("hex"),
  }));
  const sources = await supabase.from("sources").insert(sourceRows).select("id, url");
  if (sources.error) fail(sources.error, "save the pages read");
  const sourceByUrl = new Map((sources.data ?? []).map((row) => [row.url as string, row.id as string]));

  const latest = await supabase
    .from("business_twins")
    .select("version")
    .eq("workspace_id", workspaceId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error) fail(latest.error, "read the current Business Twin");
  const version = ((latest.data?.version as number | undefined) ?? 0) + 1;

  const twin = await supabase
    .from("business_twins")
    .insert({
      workspace_id: workspaceId,
      analysis_id: analysisId,
      version,
      status: "draft",
      company_name: result.companyName,
      summary: result.summary,
      positioning: result.positioning,
      primary_buyer: result.primaryBuyer,
      problem: result.problem,
      outcome: result.outcome,
      sales_motion: result.salesMotion,
      never_claim: result.neverClaim,
      facts: result.facts,
    })
    .select("id")
    .single();
  if (twin.error) fail(twin.error, "save the Business Twin");
  const twinId = twin.data.id as string;

  if (result.claims.length > 0) {
    const claims = await supabase.from("claims").insert(
      result.claims.map((claim) => ({
        workspace_id: workspaceId,
        twin_id: twinId,
        source_id: claim.sourceUrl ? sourceByUrl.get(claim.sourceUrl) ?? null : null,
        statement: claim.statement,
        category: claim.category,
        status: "inferred",
        confidence: claim.confidence,
        quote: claim.quote,
        quote_verified: claim.verified,
      })),
    );
    if (claims.error) fail(claims.error, "save the claims");
  }

  if (result.segments.length > 0) {
    const segments = await supabase.from("segments").insert(
      result.segments.map((segment) => ({
        workspace_id: workspaceId,
        twin_id: twinId,
        name: segment.name,
        fit: segment.fit,
        reason: segment.reason,
        why_it_fits: segment.whyItFits,
        risks: segment.risks,
        angle: segment.angle,
      })),
    );
    if (segments.error) fail(segments.error, "save the segments");
  }

  await supabase
    .from("analyses")
    .update({
      status: "complete",
      reader: result.reader ?? null,
      model: result.usage?.model ?? null,
      pages_read: pages.length,
      input_tokens: result.usage?.inputTokens ?? 0,
      output_tokens: result.usage?.outputTokens ?? 0,
      cost_usd: result.usage?.costUsd ?? 0,
      result,
      finished_at: new Date().toISOString(),
    })
    .eq("id", analysisId);

  // Name the workspace after the company the first time we learn it.
  if (result.domain) await supabase.from("workspaces").update({ name: result.companyName }).eq("id", workspaceId).eq("name", result.domain);
  // A business that started without a website gets its address once it has one.
  if (result.domain) await supabase.from("workspaces").update({ domain: result.domain }).eq("id", workspaceId).is("domain", null);

  await supabase.from("audit_events").insert({
    workspace_id: workspaceId,
    action: "analysis.completed",
    subject_type: "business_twin",
    subject_id: twinId,
    detail: {
      domain: result.domain,
      version,
      pages_read: pages.length,
      claims: result.claims.length,
      verified_claims: result.claims.filter((claim) => claim.verified).length,
      cost_usd: result.usage?.costUsd ?? 0,
    },
  });

  return twinId;
}
