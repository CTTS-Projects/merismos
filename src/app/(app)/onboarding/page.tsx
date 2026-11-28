import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding-flow";
import { ANSWERS_SOURCE, type BusinessAnswers } from "@/lib/analysis/answers";
import type { AnalysisResult } from "@/lib/analysis/types";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New workspace" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const { start } = await searchParams;
  const viewer = await getViewer();
  const integrations = integrationStatus();
  const domain = viewer.mode === "live" ? viewer.workspace?.domain ?? "" : "";
  const workspaceId = viewer.mode === "live" && !viewer.setupNeeded ? viewer.workspace?.id ?? null : null;
  const previousAnswers = workspaceId ? await latestAnswers(workspaceId) : null;

  return (
    <OnboardingFlow
      defaultUrl={domain || (integrations.ai ? "" : "merismos.ai")}
      defaultAnswers={previousAnswers}
      // Straight to the questions when asked, or when the profile came from answers and there's still no website.
      startWith={start === "questions" || (previousAnswers && !domain && start !== "website") ? "questions" : "website"}
      live={integrations.ai}
      reader={integrations.firecrawl ? "firecrawl" : "basic"}
      canSave={viewer.mode === "live" && !viewer.setupNeeded}
    />
  );
}

/** The answers behind the newest answers-based profile, so they can be edited instead of retyped. */
async function latestAnswers(workspaceId: string): Promise<BusinessAnswers | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("analyses")
    .select("result")
    .eq("workspace_id", workspaceId)
    .eq("url", ANSWERS_SOURCE)
    .eq("status", "complete")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return ((data?.result as AnalysisResult | null)?.answers ?? null);
}
