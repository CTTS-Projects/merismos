import type { SupabaseClient } from "@supabase/supabase-js";
import { brandVoiceFor } from "@/lib/brand/store";
import { getKnowledge } from "@/lib/data/knowledge";
import { getInputs, latestRun } from "@/lib/data/research-store";
import { twinContext } from "@/lib/research/route-context";
import type { CompetitorResearch } from "@/lib/research/types";
import type { Workspace } from "@/lib/data/viewer";
import type { PublicityContext } from "./write.ts";

/** Everything the press release and pitches may draw on, for one business. */
export async function publicityContext(supabase: SupabaseClient, workspace: Workspace): Promise<PublicityContext> {
  const [twin, knowledge, competitors, listed, voice] = await Promise.all([
    twinContext(workspace),
    getKnowledge(workspace.id),
    latestRun<CompetitorResearch>(workspace.id, "competitors").catch(() => null),
    getInputs(workspace.id, "competitors").catch(() => [] as string[]),
    brandVoiceFor(supabase, workspace.id),
  ]);
  const named = competitors?.result.competitors.filter((item) => !item.error).map((item) => `${item.name} (${item.domain})`) ?? [];
  return {
    company: twin.company,
    domain: twin.domain,
    summary: twin.summary,
    buyer: twin.buyer,
    segments: twin.segments,
    competitors: (named.length ? named : listed).slice(0, 6),
    approvedClaims: twin.approvedClaims,
    neverClaim: knowledge?.twin.neverClaim ?? [],
    voice,
  };
}
