import { z } from "zod";
import { StoreError } from "@/lib/data/analysis-store";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { routeContext } from "@/lib/research/route-context";
import { speak, VoiceError } from "@/lib/video/voice";
import type { VideoScriptsResult } from "@/lib/video/write";

export const maxDuration = 90;

const requestSchema = z.object({ runId: z.string().uuid(), scriptId: z.string().regex(/^v[1-9]$/) });

/**
 * POST /api/ads/video/voice → MP3: the voiceover for one saved script. The
 * words come from the saved script, never from the request, so this can't be
 * used to voice anything else.
 */
export async function POST(request: Request) {
  if (!integrationStatus().voice) return Response.json({ error: "Voiceovers need ELEVENLABS_API_KEY in Vercel." }, { status: 503 });
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Write the scripts again, then add the voice." }, { status: 400 });
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: "Sign in to add a voice." }, { status: 401 });

  const { supabase, workspace } = context;
  const { data } = await supabase
    .from("research_runs")
    .select("result")
    .eq("id", parsed.data.runId)
    .eq("workspace_id", workspace.id)
    .eq("kind", "video_scripts")
    .eq("status", "complete")
    .maybeSingle();
  const script = (data?.result as VideoScriptsResult | null)?.scripts?.find((item) => item.id === parsed.data.scriptId);
  if (!script) return Response.json({ error: "That script isn't saved in this business any more. Write the scripts again." }, { status: 404 });
  if (!script.voiceover.trim()) return Response.json({ error: "This script has no voiceover." }, { status: 400 });

  let runId: string | null = null;
  try {
    runId = await startRun(supabase, workspace.id, "voiceover", { scriptsRun: parsed.data.runId, script: script.id, characters: script.voiceover.length });
    const audio = await speak(script.voiceover);
    await completeRun(supabase, workspace.id, runId, "voiceover", { characters: script.voiceover.length, bytes: audio.byteLength });
    return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "private, no-store" } });
  } catch (error) {
    const known = error instanceof VoiceError || error instanceof StoreError;
    const message = known ? error.message : "Making the voiceover failed. Try again.";
    if (!known) console.error("[ads/video/voice]", error);
    if (runId) await failRun(supabase, workspace.id, runId, "voiceover", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
