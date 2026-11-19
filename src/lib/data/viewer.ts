import { connection } from "next/server";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type Workspace = { id: string; name: string; domain: string | null };

export type Viewer =
  | { mode: "demo" }
  | { mode: "signed-out" }
  | { mode: "live"; user: { id: string; email: string }; workspace: Workspace | null; setupNeeded: boolean };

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

  const { data: membership, error } = await supabase
    .from("workspace_members")
    .select("role, workspaces(id, name, domain)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) return { mode: "live", user, workspace: null, setupNeeded: isMissingSchema(error) };
  const workspace = (membership?.workspaces ?? null) as Workspace | null;
  return { mode: "live", user, workspace, setupNeeded: false };
});
