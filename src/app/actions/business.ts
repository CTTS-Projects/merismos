"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { BUSINESS_COOKIE, businessNameProblem, MAX_BUSINESSES } from "@/lib/business";
import { hashInviteToken, inviteEmail, inviteLink, isInviteToken, newInviteToken, type InviteRole } from "@/lib/business-invites";
import { audit } from "@/lib/data/connections";
import { getViewer, isMissingSchema } from "@/lib/data/viewer";
import { sendEmail, emailReady } from "@/lib/delivery/email";
import { isEmailAllowed } from "@/lib/env";
import { siteUrl } from "@/lib/site";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Several businesses in one account: switch between them, or add one. The
 * cookie only remembers which of your own businesses you're in; the database
 * still decides what each business's members can see.
 */

export type SwitchResult = { ok: true } | { ok: false; error: string };
export type AddBusinessState = { error?: string; name?: string };

async function rememberBusiness(id: string) {
  const store = await cookies();
  store.set(BUSINESS_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
}

export async function switchBusiness(id: string): Promise<SwitchResult> {
  const viewer = await getViewer();
  if (viewer.mode !== "live") return { ok: false, error: "Sign in first." };
  if (!viewer.businesses.some((business) => business.id === id)) return { ok: false, error: "That business isn't in your account." };
  // Setting the cookie re-renders the page for the business just picked.
  await rememberBusiness(id);
  return { ok: true };
}

export async function addBusiness(_previous: AddBusinessState, formData: FormData): Promise<AddBusinessState> {
  const name = String(formData.get("name") ?? "").trim();
  const problem = businessNameProblem(name);
  if (problem) return { error: problem, name };

  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase) return { error: "Sign in first.", name };
  if (viewer.setupNeeded) return { error: "The database isn't set up yet.", name };
  if (!isEmailAllowed(viewer.user.email)) return { error: "This account isn't allowed to add businesses.", name };
  // Businesses you were invited into don't count: only the ones you own.
  if (viewer.businesses.filter((business) => business.role === "owner").length >= MAX_BUSINESSES) {
    return { error: `You can own up to ${MAX_BUSINESSES} businesses in one account.`, name };
  }
  if (viewer.businesses.some((business) => business.name.toLowerCase() === name.toLowerCase())) {
    return { error: "You already have a business with that name.", name };
  }

  const made = await supabase.rpc("create_workspace", { p_name: name, p_domain: null });
  if (made.error || !made.data) {
    if (made.error) console.error("[actions/business]", made.error.message);
    return { error: isMissingSchema(made.error) ? "The database isn't set up yet." : "Couldn't add the business. Try again.", name };
  }
  const id = made.data as string;
  await audit(supabase, id, "business.created", { name });
  await rememberBusiness(id);
  // Step 1 for the new business: read its website, or answer a few questions.
  redirect("/onboarding");
}

// ---------------------------------------------------------------------------
// Business settings: the name, the people, and removing the business.
// ---------------------------------------------------------------------------

export type PeopleResult = { ok: true; message: string; link?: string } | { ok: false; error: string };

async function current() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  const me = viewer.businesses.find((business) => business.id === viewer.workspace?.id);
  return { viewer, supabase, workspace: viewer.workspace, role: me?.role ?? "editor", userId: viewer.user.id, email: viewer.user.email };
}

/** The database's own words for the refusals it raises on purpose; anything else gets a plain retry message. */
function refusal(error: { code?: string; message?: string } | null, fallback: string): string {
  if (error && ["42501", "23514", "55000", "P0002", "22023"].includes(error.code ?? "") && error.message) return error.message;
  if (isMissingSchema(error)) return "The database needs an update. It happens by itself on the next deploy.";
  if (error) console.error("[actions/business]", error.code, error.message);
  return fallback;
}

export async function renameBusiness(name: string): Promise<PeopleResult> {
  const clean = name.trim();
  const problem = businessNameProblem(clean);
  if (problem) return { ok: false, error: problem };
  const context = await current();
  if (!context) return { ok: false, error: "Sign in first." };
  const { error } = await context.supabase.from("workspaces").update({ name: clean }).eq("id", context.workspace.id);
  if (error) return { ok: false, error: refusal(error, "Couldn't rename it. Try again.") };
  await audit(context.supabase, context.workspace.id, "business.renamed", { from: context.workspace.name, to: clean });
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

const inviteSchema = z.object({
  email: z.email("Enter a valid email address.").max(320).transform((value) => value.trim().toLowerCase()),
  role: z.enum(["owner", "editor"]),
});

export async function invitePerson(email: string, role: InviteRole): Promise<PeopleResult> {
  const parsed = inviteSchema.safeParse({ email: email.trim(), role });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the email address." };
  const context = await current();
  if (!context) return { ok: false, error: "Sign in first." };
  if (context.role !== "owner") return { ok: false, error: "Only an owner can invite people." };

  const token = newInviteToken();
  const { data, error } = await context.supabase.rpc("invite_to_business", {
    ws: context.workspace.id,
    p_email: parsed.data.email,
    p_role: parsed.data.role,
    p_token_hash: hashInviteToken(token),
  });
  if (error) return { ok: false, error: refusal(error, "Couldn't create the invite. Try again.") };
  if (data === "member") return { ok: false, error: `${parsed.data.email} is already in this business.` };
  await audit(context.supabase, context.workspace.id, "business.invited", { email: parsed.data.email, role: parsed.data.role });

  const link = inviteLink(siteUrl(), token);
  if (!emailReady()) return { ok: true, message: `Invite ready. Email isn't set up, so copy the link and send it to ${parsed.data.email} yourself.`, link };
  const message = inviteEmail({ business: context.workspace.name, inviter: context.email || "Someone", role: parsed.data.role, link });
  const sent = await sendEmail({ to: [parsed.data.email], ...message });
  revalidatePath("/business");
  return sent.sent
    ? { ok: true, message: `Invite sent to ${parsed.data.email}. The link works for 14 days.`, link }
    : { ok: true, message: `The invite is ready, but the email didn't send (${sent.error ?? "unknown error"}). Copy the link and send it yourself.`, link };
}

export async function cancelInvite(id: string): Promise<PeopleResult> {
  const context = await current();
  if (!context) return { ok: false, error: "Sign in first." };
  if (context.role !== "owner") return { ok: false, error: "Only an owner can cancel invites." };
  const { error } = await context.supabase.from("workspace_invites").delete().eq("id", id).eq("workspace_id", context.workspace.id);
  if (error) return { ok: false, error: refusal(error, "Couldn't cancel it. Try again.") };
  await audit(context.supabase, context.workspace.id, "business.invite_cancelled", { id });
  revalidatePath("/business");
  return { ok: true, message: "Cancelled. The link no longer works." };
}

export async function changeRole(userId: string, role: InviteRole): Promise<PeopleResult> {
  if (role !== "owner" && role !== "editor") return { ok: false, error: "Unknown role." };
  const context = await current();
  if (!context) return { ok: false, error: "Sign in first." };
  const { error } = await context.supabase.rpc("set_member_role", { ws: context.workspace.id, p_user: userId, p_role: role });
  if (error) return { ok: false, error: refusal(error, "Couldn't change it. Try again.") };
  await audit(context.supabase, context.workspace.id, "business.role_changed", { userId, role });
  revalidatePath("/business");
  return { ok: true, message: role === "owner" ? "Now an owner." : "Now an editor." };
}

/** Remove someone, or yourself (leave). Leaving takes you to your next business. */
export async function removePerson(userId: string): Promise<PeopleResult> {
  const context = await current();
  if (!context) return { ok: false, error: "Sign in first." };
  const leaving = userId === context.userId;
  if (leaving) await audit(context.supabase, context.workspace.id, "business.left", {});
  const { error } = await context.supabase.rpc("remove_member", { ws: context.workspace.id, p_user: userId });
  if (error) return { ok: false, error: refusal(error, "Couldn't remove them. Try again.") };
  if (leaving) {
    (await cookies()).delete(BUSINESS_COOKIE);
    redirect("/");
  }
  await audit(context.supabase, context.workspace.id, "business.removed_person", { userId });
  revalidatePath("/business");
  return { ok: true, message: "Removed. They can't open this business any more." };
}

export async function deleteBusiness(typedName: string): Promise<PeopleResult> {
  const context = await current();
  if (!context) return { ok: false, error: "Sign in first." };
  if (context.role !== "owner") return { ok: false, error: "Only an owner can remove a business." };
  if (typedName.trim().toLowerCase() !== context.workspace.name.trim().toLowerCase()) {
    return { ok: false, error: `Type the name exactly as shown: ${context.workspace.name}` };
  }
  const { error } = await context.supabase.rpc("delete_business", { ws: context.workspace.id });
  if (error) return { ok: false, error: refusal(error, "Couldn't remove it. Try again.") };
  (await cookies()).delete(BUSINESS_COOKIE);
  redirect("/");
}

/** From the invite link: join the business, then open it. */
export async function joinBusiness(token: string): Promise<PeopleResult> {
  if (!isInviteToken(token)) return { ok: false, error: "This invite link isn't complete. Open it again from the email." };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Sign in first." };
  const { data, error } = await supabase.rpc("accept_invite", { p_token_hash: hashInviteToken(token) });
  if (error || !data) return { ok: false, error: refusal(error, "Couldn't join. Try again.") };
  await audit(supabase, data as string, "business.joined", {});
  await rememberBusiness(data as string);
  redirect("/");
}
