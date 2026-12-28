"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/lib/data/viewer";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

async function liveContext() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspaceId: viewer.workspace.id };
}

/**
 * Approves a Business Twin version. Its source-verified claims become
 * approved; unverified ones stay inferred until someone reviews them.
 * Approval never authorises sending anything.
 */
export async function approveTwin(twinId: string): Promise<ActionResult> {
  const id = z.uuid().safeParse(twinId);
  if (!id.success) return { ok: false, error: "Unknown Business Twin." };
  const context = await liveContext();
  if (!context) return { ok: false, error: "Sign in to approve." };

  const { error } = await context.supabase.rpc("approve_twin", { p_twin: id.data });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/knowledge");
  return { ok: true };
}

const claimUpdate = z.object({
  claimId: z.uuid(),
  status: z.enum(["approved", "disputed", "inferred"]),
});

/** Approve, dispute or reopen a single claim. Recorded in the audit log. */
export async function setClaimStatus(_previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = claimUpdate.safeParse({ claimId: formData.get("claimId"), status: formData.get("status") });
  if (!parsed.success) return { ok: false, error: "That fact could not be selected. Reload the profile and try again." };
  const context = await liveContext();
  if (!context) return { ok: false, error: "Sign in to review this fact." };

  const { data: claims } = await context.supabase.auth.getClaims();
  const { data, error } = await context.supabase
    .from("claims")
    .update({ status: parsed.data.status, reviewed_by: claims?.claims?.sub ?? null, reviewed_at: new Date().toISOString() })
    .eq("id", parsed.data.claimId)
    .eq("workspace_id", context.workspaceId)
    .select("id")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Couldn't save this change. Check your business access and try again." };

  await context.supabase.from("audit_events").insert({
    workspace_id: context.workspaceId,
    action: `claim.${parsed.data.status === "inferred" ? "reopened" : parsed.data.status}`,
    subject_type: "claim",
    subject_id: parsed.data.claimId,
  });
  revalidatePath("/knowledge");
  return { ok: true };
}
