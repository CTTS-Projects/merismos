import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Who hears about a workspace's alerts and the agent's work: its owners and
 * editors, up to 10. Needs the admin client (reads sign-in emails).
 */
export async function workspaceRecipients(admin: SupabaseClient, workspaceId: string): Promise<{ name: string; emails: string[] }> {
  const [{ data: workspace }, { data: members }] = await Promise.all([
    admin.from("workspaces").select("name").eq("id", workspaceId).maybeSingle(),
    admin.from("workspace_members").select("user_id, role").eq("workspace_id", workspaceId).in("role", ["owner", "editor"]),
  ]);
  const emails: string[] = [];
  for (const member of ((members ?? []) as { user_id: string }[]).slice(0, 10)) {
    const { data } = await admin.auth.admin.getUserById(member.user_id);
    if (data.user?.email) emails.push(data.user.email);
  }
  return { name: (workspace as { name?: string } | null)?.name ?? "Your workspace", emails };
}
