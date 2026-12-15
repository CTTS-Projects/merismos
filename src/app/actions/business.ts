"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BUSINESS_COOKIE, businessNameProblem, MAX_BUSINESSES } from "@/lib/business";
import { audit } from "@/lib/data/connections";
import { getViewer, isMissingSchema } from "@/lib/data/viewer";
import { isEmailAllowed } from "@/lib/env";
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
  if (viewer.businesses.length >= MAX_BUSINESSES) return { error: `You can have up to ${MAX_BUSINESSES} businesses in one account.`, name };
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
