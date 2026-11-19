import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding-flow";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";

export const metadata: Metadata = { title: "New workspace" };

export default async function OnboardingPage() {
  const viewer = await getViewer();
  const integrations = integrationStatus();
  const domain = viewer.mode === "live" ? viewer.workspace?.domain ?? "" : "";

  return (
    <OnboardingFlow
      defaultUrl={domain || (integrations.anthropic ? "" : "merismos.ai")}
      live={integrations.anthropic}
      reader={integrations.firecrawl ? "firecrawl" : "basic"}
      canSave={viewer.mode === "live" && !viewer.setupNeeded}
    />
  );
}
