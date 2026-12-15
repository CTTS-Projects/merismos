"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { cleanSource, isSlug } from "@/lib/pages/rules";
import { notifyOwners } from "@/lib/pages/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * What visitors to a landing page can do: be counted once, and leave their
 * details. Both go through database functions that only act on live pages.
 */

const versionSchema = z.enum(["a", "b"]);

export async function countView(slug: string, version: string): Promise<void> {
  if (!isSlug(slug) || !versionSchema.safeParse(version).success) return;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return;
  await supabase.rpc("landing_view", { p_slug: slug, p_version: version });
}

export type LeadState = { done?: boolean; error?: string; fields?: Record<string, string> };

const leadSchema = z.object({
  slug: z.string().refine(isSlug),
  version: versionSchema,
  email: z.string().trim().max(254).email(),
  name: z.string().trim().max(120).optional(),
  company: z.string().trim().max(160).optional(),
  message: z.string().trim().max(2000).optional(),
  source: z.string().max(2500).optional(),
  // Left empty by people; bots fill every field.
  website: z.string().max(0).optional(),
  started: z.coerce.number().int().optional(),
});

export async function submitLead(_previous: LeadState, formData: FormData): Promise<LeadState> {
  const raw = Object.fromEntries([...formData.entries()].filter(([, value]) => typeof value === "string")) as Record<string, string>;
  const fields = { email: raw.email ?? "", name: raw.name ?? "", company: raw.company ?? "", message: raw.message ?? "" };
  const parsed = leadSchema.safeParse({ ...raw, name: raw.name || undefined, company: raw.company || undefined, message: raw.message || undefined });
  if (!parsed.success) {
    const emailProblem = parsed.error.issues.some((issue) => issue.path[0] === "email");
    if (raw.website) return { done: true };
    return { error: emailProblem ? "Check your email address." : "Something in the form isn't right. Check it and try again.", fields };
  }
  const input = parsed.data;
  // Filled in faster than a person could: thank them and keep nothing.
  if (input.started && Date.now() - input.started < 1500) return { done: true };

  let source: Record<string, string> = {};
  try {
    source = cleanSource(JSON.parse(input.source || "{}") as Record<string, string>);
  } catch {
    source = {};
  }
  const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const ipHash = forwarded ? createHash("sha256").update(`${forwarded}|${input.slug}`).digest("hex") : null;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "This form isn't working right now. Try again later.", fields };
  const { data, error } = await supabase.rpc("landing_submit", {
    p_slug: input.slug,
    p_version: input.version,
    p_email: input.email,
    p_name: input.name ?? null,
    p_company: input.company ?? null,
    p_message: input.message ?? null,
    p_source: source,
    p_ip_hash: ipHash,
  });
  if (error) {
    console.error("[landing] submit", error.code);
    return { error: "Your details couldn't be sent. Try again in a minute.", fields };
  }
  if (data === "closed") return { error: "This page isn't taking details any more.", fields };
  if (data === "busy") return { error: "Too many tries from here. Try again in a few minutes.", fields };
  if (data === "saved") {
    const lead = { email: input.email.toLowerCase(), name: input.name ?? null, company: input.company ?? null, message: input.message ?? null, source };
    after(() => notifyOwners(input.slug, lead).catch((caught) => console.error("[landing] notify", caught instanceof Error ? caught.message : caught)));
  }
  return { done: true };
}
