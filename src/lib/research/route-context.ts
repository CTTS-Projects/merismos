import type { SupabaseClient } from "@supabase/supabase-js";
import { getKnowledge } from "@/lib/data/knowledge";
import { chooseBusiness } from "@/lib/business";
import { asWorkspace, loadBusinesses, pickedBusiness, type Workspace } from "@/lib/data/viewer";
import { isEmailAllowed } from "@/lib/env";
import { createSupabaseServerClient, type SupabaseServerClient } from "@/lib/supabase/server";

/**
 * Who is asking, and where results go. Live research spends API credit, so
 * when Supabase is configured it needs a signed-in, allowed user with a
 * workspace. Locally without Supabase it runs but isn't saved.
 */
export type RouteContext =
  | { saved: true; supabase: SupabaseServerClient; userId: string; workspace: Workspace }
  | { saved: false; note: string };

/**
 * `business` pins a particular business, for a platform sign-in that comes back
 * after the person may have switched: the connection belongs where it started.
 */
export async function routeContext(business?: string): Promise<RouteContext | Response> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (process.env.NODE_ENV === "production") return Response.json({ error: "Research needs sign-in. Add your Supabase keys first." }, { status: 503 });
    return { saved: false, note: "Not saved: add your Supabase keys to keep results." };
  }
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return Response.json({ error: "Sign in to run research." }, { status: 401 });
  const email = typeof data.claims.email === "string" ? data.claims.email : "";
  const { businesses, error } = await loadBusinesses(supabase, userId);
  // ALLOWED_EMAILS decides who may start a business; anyone invited into one may work in it.
  if (!isEmailAllowed(email) && businesses.length === 0) return Response.json({ error: "This account isn't allowed to run research." }, { status: 403 });
  const chosen = business ? businesses.find((each) => each.id === business) ?? null : chooseBusiness(businesses, await pickedBusiness());
  if (!error && business && !chosen && businesses.length) {
    return Response.json({ error: "That business isn't in your account any more." }, { status: 409 });
  }
  if (error || !chosen) {
    return Response.json({ error: "Analyse your website in New workspace first. Research is saved to that workspace." }, { status: 409 });
  }
  return { saved: true, supabase, userId, workspace: asWorkspace(chosen) };
}

export type TwinContext = { company: string; domain: string; summary: string; buyer: string; segments: string[]; approvedClaims: string[] };

/** What the research prompts need to know about the company, from the newest Business Twin. */
export async function twinContext(workspace: Workspace, client?: SupabaseClient): Promise<TwinContext> {
  const knowledge = await getKnowledge(workspace.id, client);
  return {
    company: knowledge?.twin.companyName ?? workspace.name,
    domain: workspace.domain ?? "",
    summary: [knowledge?.twin.summary, knowledge?.twin.positioning].filter(Boolean).join(" "),
    buyer: knowledge?.twin.primaryBuyer ?? "",
    segments: knowledge?.segments.map((segment) => segment.name) ?? [],
    approvedClaims: knowledge?.claims.filter((claim) => claim.status === "approved").map((claim) => claim.statement) ?? [],
  };
}
