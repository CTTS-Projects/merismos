"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/data/connections";
import { getViewer } from "@/lib/data/viewer";
import { cleanVersion, LIMITS, type LandingVersion, type PageStatus, type VersionKey } from "@/lib/pages/rules";
import { insertDraft } from "@/lib/pages/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** The owner's side of landing pages: start, edit, publish, pick a winner, remove. */

export type PageActionResult = { ok: true; message?: string } | { ok: false; error: string };

async function context() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspace: viewer.workspace };
}

export async function startBlankPage(): Promise<PageActionResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const company = found.workspace.name;
  const created = await insertDraft(found.supabase, found.workspace.id, {
    name: `${company} page`,
    versions: [{ key: "a", angle: "First idea", headline: `${company}: what you get, in one line`, subhead: "Who it's for and why it's different, in one or two sentences.", points: ["A concrete benefit", "Another one", "A third"], cta: "Get in touch", facts: [] }],
  });
  if ("error" in created) return { ok: false, error: created.error };
  await audit(found.supabase, found.workspace.id, "pages.created", { pageId: created.id, by: "blank" });
  redirect(`/pages/${created.id}`);
}

const versionInput = z.object({
  key: z.enum(["a", "b"]),
  angle: z.string().max(200).default(""),
  headline: z.string().max(400).default(""),
  subhead: z.string().max(800).default(""),
  points: z.array(z.string().max(400)).max(8).default([]),
  cta: z.string().max(200).default(""),
  facts: z.array(z.string().max(600)).max(20).default([]),
});

const saveInput = z.object({
  name: z.string().trim().min(1, "Give the page a name.").max(LIMITS.name),
  versions: z.array(versionInput).min(1).max(2),
  askCompany: z.boolean(),
  askMessage: z.boolean(),
  notify: z.boolean(),
  privacyUrl: z.string().trim().max(500).default(""),
});

export async function savePage(id: string, input: z.input<typeof saveInput>): Promise<PageActionResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const parsed = saveInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Something in the page isn't right." };
  const { name, askCompany, askMessage, notify } = parsed.data;
  const privacyUrl = parsed.data.privacyUrl;
  if (privacyUrl && !/^https:\/\/[^\s]+\.[^\s]+$/.test(privacyUrl)) return { ok: false, error: "The privacy policy link must start with https://" };

  const versions: LandingVersion[] = [];
  const keys: VersionKey[] = ["a", "b"];
  for (const [index, raw] of parsed.data.versions.entries()) {
    const version = cleanVersion({ ...raw, key: keys[index] });
    if (typeof version === "string") return { ok: false, error: version };
    versions.push(version);
  }
  const { data: current } = await found.supabase.from("landing_pages").select("winner").eq("id", id).eq("workspace_id", found.workspace.id).maybeSingle();
  if (!current) return { ok: false, error: "That page isn't in this business." };
  const winner = current.winner && versions.some((version) => version.key === current.winner) ? current.winner : null;

  const { error } = await found.supabase
    .from("landing_pages")
    .update({ name, versions, ask_company: askCompany, ask_message: askMessage, notify, privacy_url: privacyUrl || null, winner, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("workspace_id", found.workspace.id);
  if (error) return { ok: false, error: "Couldn't save the page. Try again." };
  revalidatePath(`/pages/${id}`);
  return { ok: true, message: "Saved." };
}

export async function setPageStatus(id: string, status: PageStatus): Promise<PageActionResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  if (!["draft", "live", "paused"].includes(status)) return { ok: false, error: "That isn't a page state." };
  const { data: page } = await found.supabase.from("landing_pages").select("versions, published_at").eq("id", id).eq("workspace_id", found.workspace.id).maybeSingle();
  if (!page) return { ok: false, error: "That page isn't in this business." };
  if (status === "live") {
    for (const version of (page.versions ?? []) as LandingVersion[]) {
      const checked = cleanVersion(version);
      if (typeof checked === "string") return { ok: false, error: checked };
    }
  }
  const { error } = await found.supabase
    .from("landing_pages")
    .update({ status, updated_at: new Date().toISOString(), ...(status === "live" && !page.published_at ? { published_at: new Date().toISOString() } : {}) })
    .eq("id", id)
    .eq("workspace_id", found.workspace.id);
  if (error) return { ok: false, error: "Couldn't change the page. Try again." };
  await audit(found.supabase, found.workspace.id, status === "live" ? "pages.published" : "pages.paused", { pageId: id });
  revalidatePath(`/pages/${id}`);
  revalidatePath("/pages");
  return { ok: true, message: status === "live" ? "Your page is live." : "Your page is off. Visitors see a short note instead." };
}

export async function pickWinner(id: string, winner: VersionKey | null): Promise<PageActionResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  if (winner !== null && winner !== "a" && winner !== "b") return { ok: false, error: "Pick version A or B." };
  const { error } = await found.supabase.from("landing_pages").update({ winner, updated_at: new Date().toISOString() }).eq("id", id).eq("workspace_id", found.workspace.id);
  if (error) return { ok: false, error: "Couldn't change the page. Try again." };
  await audit(found.supabase, found.workspace.id, "pages.winner", { pageId: id, winner });
  revalidatePath(`/pages/${id}`);
  return { ok: true, message: winner ? `Everyone now sees version ${winner.toUpperCase()}.` : "Both versions are being tested again." };
}

export async function deletePage(id: string, typedName: string): Promise<PageActionResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { data: page } = await found.supabase.from("landing_pages").select("name").eq("id", id).eq("workspace_id", found.workspace.id).maybeSingle();
  if (!page) return { ok: false, error: "That page isn't in this business." };
  if (typedName.trim() !== page.name) return { ok: false, error: "Type the page's name exactly to remove it." };
  const { error } = await found.supabase.from("landing_pages").delete().eq("id", id).eq("workspace_id", found.workspace.id);
  if (error) return { ok: false, error: "Couldn't remove the page. Try again." };
  await audit(found.supabase, found.workspace.id, "pages.deleted", { pageId: id, name: page.name });
  revalidatePath("/pages");
  redirect("/pages");
}

export async function deleteLead(id: string): Promise<PageActionResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  const { data, error } = await found.supabase.from("leads").delete().eq("id", id).eq("workspace_id", found.workspace.id).select("id, page_id");
  if (error || !data?.length) return { ok: false, error: "Couldn't remove that lead." };
  await audit(found.supabase, found.workspace.id, "leads.deleted", { leadId: id });
  if (data[0].page_id) revalidatePath(`/pages/${data[0].page_id}`);
  return { ok: true, message: "Removed." };
}
