"use server";

import { z } from "zod";
import { emailReady, escapeHtml, sendEmail } from "@/lib/delivery/email";
import { isMissingSchema } from "@/lib/data/viewer";
import { legalDetails } from "@/lib/legal";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type AccessState = { done?: boolean; error?: string; email?: string; website?: string };

const schema = z.object({
  email: z.email("Enter a valid email address.").max(320, "That email is too long."),
  website: z.string().max(300, "That address is too long.").optional(),
});

/** Saves an early-access request from merismos.io and, if email is set up, tells the team. */
export async function requestAccess(_: AccessState, formData: FormData): Promise<AccessState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const website = String(formData.get("website") ?? "").trim();
  // The hidden field is only ever filled in by bots: thank them and drop it.
  if (String(formData.get("company_site") ?? "")) return { done: true, email };

  const parsed = schema.safeParse({ email, website: website || undefined });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form and try again.", email, website };

  const contact = legalDetails();
  const elsewhere = contact.complete ? ` You can also email ${contact.email}.` : "";
  const admin = createSupabaseAdminClient();
  if (!admin) return { error: `Requests can't be saved right now.${elsewhere}`, email, website };

  const { error } = await admin.from("access_requests").insert({ email: parsed.data.email, website: parsed.data.website ?? null });
  if (error && error.code !== "23505") {
    console.error("[access] couldn't save request:", error.code, isMissingSchema(error) ? "database needs migrating" : error.message);
    return { error: `That didn't go through. Try again in a minute.${elsewhere}`, email, website };
  }

  // A repeat request (23505) is fine: the person is already on the list.
  if (!error && emailReady() && contact.complete) {
    const site = parsed.data.website ? ` (${parsed.data.website})` : "";
    await sendEmail({
      to: [contact.email],
      subject: `Early access request: ${parsed.data.email}`,
      text: `${parsed.data.email}${site} asked for early access on merismos.io.`,
      html: `<p><strong>${escapeHtml(parsed.data.email)}</strong>${escapeHtml(site)} asked for early access on merismos.io.</p>`,
    });
  }
  return { done: true, email: parsed.data.email };
}
