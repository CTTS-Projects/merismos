"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/data/connections";
import { getViewer, isMissingSchema } from "@/lib/data/viewer";
import { emailReady, sendEmail } from "@/lib/delivery/email";
import { cleanSteps, renderEmail, type FlowStatus, type FlowStep } from "@/lib/follow-ups/rules";
import { followUpFooter } from "@/lib/follow-ups/run";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** The owner's side of follow-up emails: the sequence, turning it on and off, and each lead. */

export type FollowUpResult = { ok: true; message: string } | { ok: false; error: string };

async function context() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspace: viewer.workspace, email: viewer.user.email };
}

const MIGRATION = "The database needs updating first. Migrations run on the next production deploy.";

const saveInput = z.object({
  steps: z.array(z.object({ day: z.union([z.number(), z.string()]), subject: z.string().max(400), body: z.string().max(6000) })).max(5),
  fromName: z.string().trim().max(80),
  replyTo: z.string().trim().max(254),
  postalAddress: z.string().trim().max(500),
});

export async function saveFlow(input: z.input<typeof saveInput>): Promise<FollowUpResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const parsed = saveInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the emails isn't right." };
  const steps = cleanSteps(parsed.data.steps);
  if (typeof steps === "string") return { ok: false, error: steps };
  const replyTo = parsed.data.replyTo.toLowerCase();
  if (replyTo && !z.string().email().safeParse(replyTo).success) return { ok: false, error: "The reply-to address doesn't look right." };
  const { data: current, error: readError } = await found.supabase.from("follow_up_flows").select("status").eq("workspace_id", found.workspace.id).maybeSingle();
  if (readError) return { ok: false, error: isMissingSchema(readError) ? MIGRATION : "Couldn't load the follow-up settings. Try again." };
  if (current?.status === "on" && (!replyTo || !parsed.data.postalAddress)) return { ok: false, error: "Add a reply-to email and a mailing address, or turn off the sequence first." };
  const { error } = await found.supabase.from("follow_up_flows").upsert(
    { workspace_id: found.workspace.id, steps, from_name: parsed.data.fromName || null, reply_to: replyTo || null, postal_address: parsed.data.postalAddress || null, updated_at: new Date().toISOString() },
    { onConflict: "workspace_id" },
  );
  if (error) return { ok: false, error: isMissingSchema(error) ? MIGRATION : "Couldn't save. Try again." };
  revalidatePath("/pages/follow-up");
  return { ok: true, message: "Saved." };
}

export async function setFlowStatus(status: FlowStatus): Promise<FollowUpResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { data: flow } = await found.supabase.from("follow_up_flows").select("steps, reply_to, postal_address, turned_on_at").eq("workspace_id", found.workspace.id).maybeSingle();
  if (!flow) return { ok: false, error: "Save the emails first." };
  if (status === "on") {
    if (!emailReady()) return { ok: false, error: "Email isn't set up on the server yet (RESEND_API_KEY and EMAIL_FROM)." };
    if (typeof cleanSteps((flow.steps ?? []) as FlowStep[]) === "string") return { ok: false, error: "Fix the emails and save them first." };
    if (!flow.reply_to) return { ok: false, error: "Add the address replies should go to, and save." };
    if (!flow.postal_address?.trim()) return { ok: false, error: "Add your business mailing address to the email footer, and save." };
  }
  const { error } = await found.supabase
    .from("follow_up_flows")
    .update({ status, updated_at: new Date().toISOString(), ...(status === "on" && !flow.turned_on_at ? { turned_on_at: new Date().toISOString() } : {}) })
    .eq("workspace_id", found.workspace.id);
  if (error) return { ok: false, error: "Couldn't change it. Try again." };
  await audit(found.supabase, found.workspace.id, status === "on" ? "follow_ups.on" : "follow_ups.off", {});
  revalidatePath("/pages/follow-up");
  return { ok: true, message: status === "on" ? "On. New leads from your landing pages get these emails; 1 in 10 get none, for comparison." : "Off. No more follow-up emails go out." };
}

/** Sends one email of the sequence to the signed-in person, as a lead would see it. */
export async function sendTestFollowUp(index: number): Promise<FollowUpResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { data: flow } = await found.supabase.from("follow_up_flows").select("steps, from_name, reply_to, postal_address").eq("workspace_id", found.workspace.id).maybeSingle();
  const step = ((flow?.steps ?? []) as FlowStep[])[index];
  if (!flow || !step) return { ok: false, error: "Save the emails first." };
  if (!flow.postal_address?.trim() || !flow.reply_to) return { ok: false, error: "Save your business mailing address and reply-to email first." };
  const email = renderEmail(step, { name: "Pat" });
  const result = await sendEmail({
    to: [found.email],
    ...email,
    subject: `[Test] ${email.subject}`,
    fromName: flow.from_name ?? found.workspace.name,
    replyTo: flow.reply_to,
    footer: followUpFooter(found.workspace.name, flow.postal_address, flow.reply_to),
  });
  return result.sent ? { ok: true, message: `Sent to ${found.email}. "Pat" stands in for the lead's name.` } : { ok: false, error: result.error ?? "Couldn't send." };
}

export async function markCustomer(leadId: string, customer: boolean): Promise<FollowUpResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { data, error } = await found.supabase
    .from("leads")
    .update(customer ? { customer_at: new Date().toISOString(), flow_next_at: null } : { customer_at: null })
    .eq("id", leadId)
    .eq("workspace_id", found.workspace.id)
    .select("page_id");
  if (error || !data?.length) return { ok: false, error: "Couldn't change that lead." };
  await audit(found.supabase, found.workspace.id, customer ? "leads.customer" : "leads.not_customer", { leadId });
  if (data[0].page_id) revalidatePath(`/pages/${data[0].page_id}`);
  return { ok: true, message: customer ? "Marked as a customer. Their follow-up emails have stopped." : "No longer marked as a customer." };
}

export async function stopLeadEmails(leadId: string): Promise<FollowUpResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { data, error } = await found.supabase
    .from("leads")
    .update({ flow_stopped: "owner", flow_next_at: null })
    .eq("id", leadId)
    .eq("workspace_id", found.workspace.id)
    .is("flow_stopped", null)
    .select("page_id");
  if (error || !data?.length) return { ok: false, error: "Couldn't stop that lead's emails." };
  await audit(found.supabase, found.workspace.id, "follow_ups.stopped_for_lead", { leadId });
  if (data[0].page_id) revalidatePath(`/pages/${data[0].page_id}`);
  return { ok: true, message: "Their follow-up emails have stopped." };
}
