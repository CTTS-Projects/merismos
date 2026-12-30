import type { SupabaseClient } from "@supabase/supabase-js";
import { audit } from "@/lib/data/connections";
import { emailReady, sendEmail } from "@/lib/delivery/email";
import type { EmailFooter } from "@/lib/delivery/footer";
import { siteUrl } from "@/lib/site";
import { nextSendAt, renderEmail, type FlowStep } from "./rules.ts";

/**
 * Sends the follow-up emails that are due, once a day, for every business
 * whose sequence is on. Paced for Resend's default limit (2 a second); what
 * doesn't fit before the deadline goes out on the next run.
 */

export type FollowUpRun = { sent: number; failed: number; finished: number; note?: string };

const PER_RUN = 150;
const PAUSE_MS = 550;

type DueLead = { id: string; email: string; name: string | null; created_at: string; flow_step: number; unsub_token: string | null };

export function unsubscribeUrl(token: string): string {
  return `${siteUrl()}/u/${token}`;
}

export function followUpFooter(business: string, postalAddress: string, replyTo: string, token?: string): EmailFooter {
  return {
    company: business,
    postalAddress,
    contactEmail: replyTo,
    note: token ? `You’re receiving this because you agreed to receive follow-up emails from ${business}.` : "This is a test. Live emails have an unsubscribe link here.",
    preference: token ? { label: "Unsubscribe", url: unsubscribeUrl(token) } : undefined,
  };
}

export async function runFollowUps(admin: SupabaseClient, deadline: number): Promise<FollowUpRun> {
  const outcome: FollowUpRun = { sent: 0, failed: 0, finished: 0 };
  if (!emailReady()) return { ...outcome, note: "Email isn't set up (RESEND_API_KEY and EMAIL_FROM)." };
  const { data: flows, error } = await admin.from("follow_up_flows").select("workspace_id, steps, from_name, reply_to, postal_address, workspaces(name)").eq("status", "on");
  if (error) return { ...outcome, note: "Follow-ups aren't set up in the database yet." };

  for (const flow of flows ?? []) {
    if (outcome.sent + outcome.failed >= PER_RUN || Date.now() > deadline) break;
    const steps = (flow.steps ?? []) as FlowStep[];
    const business = (flow.workspaces as unknown as { name: string } | null)?.name;
    const postalAddress = (flow.postal_address as string | null)?.trim();
    const replyTo = (flow.reply_to as string | null)?.trim();
    if (!business || !postalAddress || !replyTo) continue;
    const { data: due } = await admin
      .from("leads")
      .select("id, email, name, created_at, flow_step, unsub_token")
      .eq("workspace_id", flow.workspace_id)
      .eq("flow_group", "emails")
      .not("follow_up_consent_at", "is", null)
      .is("flow_stopped", null)
      .is("unsubscribed_at", null)
      .is("customer_at", null)
      .lte("flow_next_at", new Date().toISOString())
      .order("flow_next_at", { ascending: true })
      .limit(PER_RUN);

    let sentHere = 0;
    for (const lead of (due ?? []) as DueLead[]) {
      if (outcome.sent + outcome.failed >= PER_RUN || Date.now() > deadline) break;
      const step = steps[lead.flow_step];
      if (!step || !lead.unsub_token) {
        await admin.from("leads").update({ flow_stopped: "done", flow_next_at: null }).eq("id", lead.id);
        outcome.finished += 1;
        continue;
      }
      const email = renderEmail(step, lead);
      const result = await sendEmail({
        to: [lead.email],
        ...email,
        fromName: (flow.from_name as string | null) ?? business,
        replyTo,
        footer: followUpFooter(business, postalAddress, replyTo, lead.unsub_token),
        idempotencyKey: `follow-up-${lead.id}-${lead.flow_step}`,
        headers: { "List-Unsubscribe": `<${siteUrl()}/api/u/${lead.unsub_token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
      if (result.sent) {
        const next = nextSendAt(new Date(lead.created_at), steps, lead.flow_step + 1);
        await admin
          .from("leads")
          .update({ flow_step: lead.flow_step + 1, flow_next_at: next?.toISOString() ?? null, flow_stopped: next ? null : "done" })
          .eq("id", lead.id)
          .eq("flow_step", lead.flow_step)
          .is("unsubscribed_at", null)
          .is("customer_at", null)
          .is("flow_stopped", null);
        outcome.sent += 1;
        sentHere += 1;
        if (!next) outcome.finished += 1;
      } else {
        // Left due, so it's tried again on the next run.
        outcome.failed += 1;
        console.error("[follow-ups] send", result.error);
      }
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
    if (sentHere) await audit(admin, flow.workspace_id as string, "follow_ups.sent", { count: sentHere, by: "schedule" });
  }
  return outcome;
}
