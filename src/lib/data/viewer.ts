import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { BUSINESS_COOKIE, chooseBusiness, type BusinessRef } from "@/lib/business";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type Workspace = { id: string; name: string; domain: string | null };

export type Viewer =
  | { mode: "demo" }
  | { mode: "signed-out" }
  | { mode: "live"; user: { id: string; email: string }; workspace: Workspace | null; businesses: BusinessRef[]; setupNeeded: boolean };

/** PostgREST / Postgres codes meaning "the table doesn't exist yet". */
export function isMissingSchema(error: { code?: string } | null | undefined): boolean {
  return Boolean(error && (error.code === "PGRST205" || error.code === "42P01" || error.code === "PGRST202"));
}

/** The signed-in person and their workspace, once per request. */
export const getViewer = cache(async (): Promise<Viewer> => {
  // Always render per request, so adding keys takes effect without a rebuild.
  await connection();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { mode: "demo" };

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return { mode: "signed-out" };
  const user = { id: claims.sub, email: typeof claims.email === "string" ? claims.email : "" };

  const { businesses, error } = await loadBusinesses(supabase, user.id);
  if (error) return { mode: "live", user, workspace: null, businesses: [], setupNeeded: isMissingSchema(error) };
  const current = chooseBusiness(businesses, await pickedBusiness());
  return { mode: "live", user, workspace: current ? asWorkspace(current) : null, businesses, setupNeeded: false };
});

/** Every business the person belongs to, oldest first. */
export async function loadBusinesses(supabase: SupabaseClient, userId: string): Promise<{ businesses: BusinessRef[]; error: { code?: string; message: string } | null }> {
  const { data, error } = await supabase
    .from("workspace_members")
    .select("role, workspaces(id, name, domain)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(50);
  const businesses = (data ?? []).flatMap((row) => {
    const workspace = row.workspaces as unknown as Workspace | null;
    return workspace ? [{ id: workspace.id, name: workspace.name, domain: workspace.domain, role: row.role as BusinessRef["role"] }] : [];
  });
  return { businesses, error };
}

/** The business the person last switched to, from their cookie. Only a hint: see chooseBusiness. */
export async function pickedBusiness(): Promise<string | undefined> {
  return (await cookies()).get(BUSINESS_COOKIE)?.value;
}

export function asWorkspace(business: BusinessRef): Workspace {
  return { id: business.id, name: business.name, domain: business.domain };
}
