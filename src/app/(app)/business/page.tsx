import type { Metadata } from "next";
import Link from "next/link";
import { BusinessSettings, type Invite, type Person } from "@/components/business-settings";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { INVITE_DAYS } from "@/lib/business-invites";
import { getViewer, isMissingSchema } from "@/lib/data/viewer";
import { DB_UPDATE_NEEDED } from "@/lib/db-update";
import { emailReady } from "@/lib/delivery/email";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Business settings" };

export default async function BusinessPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const supabase = workspace ? await createSupabaseServerClient() : null;

  if (viewer.mode !== "live" || !workspace || !supabase) {
    return (
      <div className="page business-page">
        <PageHeader title="Business settings" description="The business's name, who can open it, and removing it." />
        <div className="inline-notice" role="status">
          <Icon name="layers" size={15} />
          <span>{viewer.mode === "live" ? <>Finish <Link href="/onboarding">step 1</Link> first: it creates your business.</> : "Sign in to manage your business and invite people."}</span>
        </div>
      </div>
    );
  }

  const since = new Date(Date.now() - INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const [people, invites] = await Promise.all([
    supabase.rpc("business_people", { ws: workspace.id }),
    supabase.from("workspace_invites").select("id, email, role, created_at").eq("workspace_id", workspace.id).is("accepted_at", null).gt("created_at", since).order("created_at", { ascending: true }),
  ]);
  const setupNeeded = isMissingSchema(people.error) || isMissingSchema(invites.error);
  const role = viewer.businesses.find((business) => business.id === workspace.id)?.role ?? "editor";

  return (
    <div className="page business-page">
      <PageHeader title="Business settings" description={`${workspace.name}: its name, who can open it, and removing it. Each business in your account has its own.`} />
      {setupNeeded ? <div className="inline-notice strong" role="alert"><Icon name="alert" size={15} /><span>{DB_UPDATE_NEEDED}</span></div> : null}
      <Link href="/brand" className="card follow-link">
        <span><strong>Brand kit</strong><small>Your colours, fonts, logo and tone of voice. Read them from your website, or set them up here if you don&rsquo;t have one.</small></span>
        <Icon name="chevronRight" size={18} />
      </Link>
      <BusinessSettings
        key={workspace.id}
        name={workspace.name}
        role={role === "owner" ? "owner" : "editor"}
        me={viewer.user.id}
        emailReady={emailReady()}
        people={((people.data ?? []) as { user_id: string; email: string; role: string; joined_at: string }[]).map<Person>((row) => ({
          userId: row.user_id,
          email: row.email,
          role: row.role === "owner" ? "owner" : "editor",
          joinedAt: row.joined_at,
        }))}
        invites={((invites.data ?? []) as { id: string; email: string; role: string; created_at: string }[]).map<Invite>((row) => ({
          id: row.id,
          email: row.email,
          role: row.role === "owner" ? "owner" : "editor",
          sentAt: row.created_at,
        }))}
      />
    </div>
  );
}
