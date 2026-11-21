"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CryptoKeyError } from "@/lib/crypto";
import { audit } from "@/lib/data/connections";
import { addChannel, ChannelError, channelsForDelivery, removeChannel } from "@/lib/data/report-channels";
import { getViewer } from "@/lib/data/viewer";
import { emailReady } from "@/lib/delivery/email";
import { CHANNEL_NAMES, parseTarget, testContent } from "@/lib/delivery/format";
import { deliver } from "@/lib/delivery/send";
import { weekOf } from "@/lib/research/report";
import { siteUrl } from "@/lib/site";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ChannelFormState = { error?: string; message?: string; resetKey?: number };

const kindSchema = z.enum(["email", "slack", "teams", "google_chat"]);

async function liveContext() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspaceId: viewer.workspace.id };
}

function describe(error: unknown): string {
  if (error instanceof ChannelError || error instanceof CryptoKeyError) return error.message;
  console.error("[actions/report-channels]", error);
  return "That didn't work. Try again.";
}

export async function addReportChannel(_: ChannelFormState, formData: FormData): Promise<ChannelFormState> {
  const kind = kindSchema.safeParse(formData.get("kind"));
  if (!kind.success) return { error: "Choose where to send it." };
  const target = parseTarget(kind.data, String(formData.get("target") ?? ""));
  if (!target.ok) return { error: target.error };
  const context = await liveContext();
  if (!context) return { error: "Sign in to choose where the summary goes." };
  try {
    await addChannel(context.supabase, context.workspaceId, { kind: kind.data, label: target.label, recipients: target.recipients, secret: target.secret });
    await audit(context.supabase, context.workspaceId, "reports.channel_added", { kind: kind.data });
  } catch (error) {
    return { error: describe(error) };
  }
  revalidatePath("/reports");
  const later = kind.data === "email" && !emailReady() ? " Emails start once RESEND_API_KEY and EMAIL_FROM are set." : "";
  return { message: `Added ${CHANNEL_NAMES[kind.data]}.${later}`, resetKey: Date.now() };
}

export async function removeReportChannel(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(formData.get("id"));
  const context = await liveContext();
  if (!id.success || !context) return;
  await removeChannel(context.supabase, context.workspaceId, id.data);
  await audit(context.supabase, context.workspaceId, "reports.channel_removed", {});
  revalidatePath("/reports");
}

/** Sends a short "you're connected" message to one destination. */
export async function sendTestMessage(id: string): Promise<{ ok: boolean; message: string }> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "That destination wasn't found." };
  const context = await liveContext();
  if (!context) return { ok: false, message: "Sign in first." };
  try {
    const channel = (await channelsForDelivery(context.supabase, context.workspaceId)).find((item) => item.id === id);
    if (!channel) return { ok: false, message: "That destination wasn't found." };
    const result = await deliver(channel, testContent(weekOf()), siteUrl());
    return result.sent ? { ok: true, message: "Test sent. Check that it arrived." } : { ok: false, message: result.error ?? "It didn't send." };
  } catch (error) {
    return { ok: false, message: describe(error) };
  }
}
