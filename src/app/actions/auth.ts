"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { BUSINESS_COOKIE } from "@/lib/business";
import { hashInviteToken, isInviteToken } from "@/lib/business-invites";
import { isEmailAllowed } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string; email?: string };

const credentials = z.object({
  email: z.email("Enter a valid email address.").transform((value) => value.trim().toLowerCase()),
  password: z.string().min(8, "Use at least 8 characters for the password."),
});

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
    if (!error.status || error.status >= 500) return { error: "Couldn't reach the sign-in service. Check your Supabase URL and try again.", email };
    if (/not confirmed/i.test(error.message)) return { error: "Confirm your email first: check your inbox for the link.", email };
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
  const invite = formData.get("invite");
  const invited = await invitedHere(supabase, invite, parsed.data.email);
  if (!isEmailAllowed(parsed.data.email) && !invited) return { error: "This email isn't on the access list for this workspace.", email };

  // Someone joining from an invite goes back to the invite to join; everyone else starts at step 1.
  const next = invited && isInviteToken(invite) ? `/join?token=${encodeURIComponent(invite)}` : "/onboarding";
  const headerList = await headers();
  const origin = headerList.get("origin") ?? `${headerList.get("x-forwarded-proto") ?? "https"}://${headerList.get("host")}`;
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) {
    if (!error.status || error.status >= 500) return { error: "Couldn't reach the sign-in service. Check your Supabase URL and try again.", email };
    return { error: error.message, email };
  }

  if (data.session) redirect(next);
  return { message: "Check your inbox and open the confirmation link, then sign in.", email };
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
