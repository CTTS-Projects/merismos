"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { BUSINESS_COOKIE } from "@/lib/business";
import { hashInviteToken, isInviteToken } from "@/lib/business-invites";
import { isLinkType } from "@/lib/auth-email/content";
import { isEmailAllowed } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** `unconfirmed`: the email isn't confirmed yet, so the form offers to send the link again. */
export type AuthState = { error?: string; message?: string; email?: string; unconfirmed?: boolean };

const emailField = z.email("Enter a valid email address.").transform((value) => value.trim().toLowerCase());
const passwordField = z.string().min(8, "Use at least 8 characters for the password.").max(72, "Use 72 characters or fewer for the password.");
const credentials = z.object({ email: emailField, password: passwordField });

const UNREACHABLE = "Couldn't reach the sign-in service. Check your Supabase URL and try again.";
const TOO_SOON = "Wait a minute, then ask again.";

/** The address the browser used, for links in emails. */
async function requestOrigin(): Promise<string> {
  const headerList = await headers();
  return headerList.get("origin") ?? `${headerList.get("x-forwarded-proto") ?? "https"}://${headerList.get("host")}`;
}

/** Errors from Supabase while it sends one of our emails, in plain words. */
function sendFailure(error: { status?: number; message: string; code?: string }): string {
  if (error.status === 429 || error.code === "over_email_send_rate_limit") return TOO_SOON;
  if (!error.status) return UNREACHABLE;
  if (error.status >= 500) return "We couldn't send the email just now. Try again in a minute.";
  return error.message;
}

/** Only same-site paths, so the sign-in redirect can't send people elsewhere. */
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

export async function signIn(_: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Sign-in isn't configured yet. Add your Supabase keys." };

  const parsed = credentials.safeParse({ email: formData.get("email"), password: formData.get("password") });
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, email };

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (!error.status || error.status >= 500) return { error: UNREACHABLE, email };
    if (error.code === "email_not_confirmed" || /not confirmed/i.test(error.message)) {
      return { error: "Confirm your email first. Open the link we sent when you created your account.", email, unconfirmed: true };
    }
    if (error.status === 429) return { error: "Too many tries. Wait a few minutes, then try again.", email };
    return { error: "That email and password don't match.", email };
  }
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Sign-in isn't configured yet. Add your Supabase keys." };

  const parsed = credentials.safeParse({ email: formData.get("email"), password: formData.get("password") });
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, email };
  if (formData.get("confirm") !== formData.get("password")) return { error: "The two passwords don't match.", email };
  const invite = formData.get("invite");
  const invited = await invitedHere(supabase, invite, parsed.data.email);
  if (!isEmailAllowed(parsed.data.email) && !invited) return { error: "This email isn't on the access list for this workspace.", email };

  // Someone joining from an invite goes back to the invite to join; everyone else starts at step 1.
  const next = invited && isInviteToken(invite) ? `/join?token=${encodeURIComponent(invite)}` : "/onboarding";
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${await requestOrigin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) {
    if (error.code === "user_already_exists") return { error: "There's already an account for this email. Sign in instead.", email };
    if (error.code === "weak_password") return { error: "Choose a stronger password: longer, and not one used on other sites.", email };
    return { error: sendFailure(error), email };
  }

  if (data.session) redirect(next);
  // With email confirmation on, Supabase answers this way for an address that already has an account.
  if (data.user && data.user.identities?.length === 0) return { error: "There's already an account for this email. Sign in instead.", email };
  return { message: `We sent a link to ${parsed.data.email}. Open it to confirm your email and you're in.`, email };
}

/** Sends the confirmation email again. */
export async function resendConfirmation(_: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Sign-in isn't configured yet. Add your Supabase keys." };
  const email = String(formData.get("email") ?? "");
  const parsed = emailField.safeParse(email);
  if (!parsed.success) return { error: "Enter your email address first.", email };
  const invite = formData.get("invite");
  const next = isInviteToken(invite) ? `/join?token=${encodeURIComponent(invite)}` : "/onboarding";
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data,
    options: { emailRedirectTo: `${await requestOrigin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) return { error: sendFailure(error), email, unconfirmed: true };
  return { message: `Sent again to ${parsed.data}. Check your spam folder too.`, email };
}

/** "Forgot your password?": emails a link to choose a new one. Says the same thing whether or not the account exists. */
export async function requestPasswordReset(_: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Sign-in isn't configured yet. Add your Supabase keys." };
  const email = String(formData.get("email") ?? "");
  const parsed = emailField.safeParse(email);
  if (!parsed.success) return { error: "Enter a valid email address.", email };
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${await requestOrigin()}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
  });
  if (error) return { error: sendFailure(error), email };
  return { message: `If there's an account for ${parsed.data}, a link to choose a new password is on its way.`, email };
}

/** The new-password page, after the reset link signed the person in. */
export async function updatePassword(_: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Sign-in isn't configured yet. Add your Supabase keys." };
  const parsed = passwordField.safeParse(formData.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (formData.get("confirm") !== formData.get("password")) return { error: "The two passwords don't match." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) {
    if (error.code === "same_password") return { error: "That's your current password. Choose a new one." };
    if (error.code === "weak_password") return { error: "Choose a stronger password: longer, and not one used on other sites." };
    if (error.code === "session_not_found" || error.status === 401) return { error: "This reset link has expired. Ask for a new one from the sign-in page." };
    if (!error.status || error.status >= 500) return { error: UNREACHABLE };
    return { error: error.message };
  }
  redirect("/");
}

/**
 * The button on /auth/confirm. The email's link opens a page with a button
 * rather than confirming straight away, because some email providers open
 * links to scan them, which would use up the one-time link before the person
 * clicks it.
 */
export async function confirmEmailLink(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/");
  const tokenHash = String(formData.get("token_hash") ?? "");
  const type = formData.get("type");
  const failed = `/login?error=${encodeURIComponent("That link has expired or was already used. Sign in, or ask for a new one.")}`;
  if (!tokenHash || !isLinkType(type)) redirect(failed);
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) redirect(failed);
  redirect(type === "recovery" ? "/reset-password" : safeNext(formData.get("next")));
}

/** An open invite for exactly this email lets someone create an account even when sign-ups are limited. */
async function invitedHere(supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>, token: FormDataEntryValue | null, email: string): Promise<boolean> {
  if (!isInviteToken(token)) return false;
  const { data } = await supabase.rpc("invite_preview", { p_token_hash: hashInviteToken(token) });
  const row = (Array.isArray(data) ? data[0] : null) as { email?: string; state?: string } | null;
  return Boolean(row && row.state === "open" && row.email === email.trim().toLowerCase());
}

export async function signOut(formData?: FormData) {
  const supabase = await createSupabaseServerClient();
  await supabase?.auth.signOut();
  // Forget which business was open, so the next person on this browser starts in their own first one.
  (await cookies()).delete(BUSINESS_COOKIE);
  // From an invite meant for another address: come back to the invite after signing in.
  const next = formData ? safeNext(formData.get("next")) : "/";
  redirect(next.startsWith("/join") ? next : "/login");
}
