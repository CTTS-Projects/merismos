import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { FollowUpEditor } from "@/components/pages/follow-up-editor";
import { getViewer, isMissingSchema } from "@/lib/data/viewer";
import { emailReady } from "@/lib/delivery/email";
import { integrationStatus } from "@/lib/env";
import { compareGroups, type FlowStatus, type FlowStep } from "@/lib/follow-ups/rules";
import { starterSteps } from "@/lib/follow-ups/write";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Follow-up emails" };

export default async function FollowUpPage() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  if (!workspace || !supabase || viewer.mode !== "live") {
    return <div className="page pages-page"><p className="muted">Sign in to set up follow-up emails.</p></div>;
  }
  const count = (group: "emails" | "holdout", customers: boolean) => {
    let query = supabase.from("leads").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id).eq("flow_group", group);
    if (customers) query = query.not("customer_at", "is", null);
    return query;
  };
  const [flow, emails, emailCustomers, holdout, holdoutCustomers, sentToday] = await Promise.all([
    supabase.from("follow_up_flows").select("status, steps, from_name, reply_to, postal_address").eq("workspace_id", workspace.id).maybeSingle(),
    count("emails", false),
    count("emails", true),
    count("holdout", false),
    count("holdout", true),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id).eq("flow_group", "emails").is("flow_stopped", null).not("flow_next_at", "is", null).not("follow_up_consent_at", "is", null),
  ]);
  const ready = !isMissingSchema(flow.error);
  const stats = { emails: { people: emails.count ?? 0, customers: emailCustomers.count ?? 0 }, holdout: { people: holdout.count ?? 0, customers: holdoutCustomers.count ?? 0 } };
  const steps = (flow.data?.steps as FlowStep[] | undefined)?.length ? (flow.data!.steps as FlowStep[]) : starterSteps(workspace.name);

  return (
    <div className="page pages-page">
      <Link href="/pages" className="back-link"><Icon name="arrowLeft" size={16} />Landing pages</Link>
      <FollowUpEditor
        status={(flow.data?.status as FlowStatus | undefined) ?? "draft"}
        saved={Boolean(flow.data)}
        steps={steps}
        fromName={(flow.data?.from_name as string | null) ?? workspace.name}
        replyTo={(flow.data?.reply_to as string | null) ?? viewer.user.email}
        postalAddress={flow.data?.postal_address ?? ""}
        stats={stats}
        waiting={sentToday.count ?? 0}
        verdict={compareGroups(stats.emails, stats.holdout)}
        ai={integrationStatus().ai}
        emailReady={emailReady()}
        ready={ready}
      />
    </div>
  );
}
