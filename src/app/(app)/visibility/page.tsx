import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { AiFixesTool } from "@/components/research/ai-fixes-tool";
import { VisibilityTool } from "@/components/research/visibility-tool";
import { getKnowledge } from "@/lib/data/knowledge";
import { getInputs, latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus, showExamples } from "@/lib/env";
import type { AiFixesResult } from "@/lib/research/ai-fixes-rules";
import { buildLlmsTxt } from "@/lib/research/llms-txt";
import { SAMPLE_QUESTIONS } from "@/lib/research/samples";
import type { CompetitorResearch, VisibilityResult } from "@/lib/research/types";
import { NeedsBusiness } from "@/components/needs-business";

export const metadata: Metadata = { title: "AI search" };

export default async function VisibilityPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  if (viewer.mode === "live" && !workspace && !showExamples(true)) return <NeedsBusiness title="AI search" description="Ask AI assistants the questions your buyers ask, and see whether they mention you." />;
  const integrations = integrationStatus();

  const [run, questions, knowledge, competitors, fixes] = workspace
    ? await Promise.all([
        latestRun<VisibilityResult>(workspace.id, "visibility"),
        getInputs(workspace.id, "questions"),
        getKnowledge(workspace.id),
        latestRun<CompetitorResearch>(workspace.id, "competitors"),
        // Before migration 0010 there are no saved fixes; the card still works.
        latestRun<AiFixesResult>(workspace.id, "ai_fixes").catch(() => null),
      ])
    : [null, [], null, null, null];

  const defaults = {
    brand: run?.result.brand ?? knowledge?.twin.companyName ?? (workspace ? "" : "Sample Co"),
    domain: run?.result.domain ?? workspace?.domain ?? (workspace ? "" : "sample.example"),
    competitors: run?.result.competitors ?? competitors?.result.competitors.map((competitor) => competitor.name) ?? (workspace ? [] : ["Rival One", "Rival Two"]),
    questions: questions.length ? questions : workspace ? [] : SAMPLE_QUESTIONS,
  };

  return (
    <div className="page research-page">
      <PageHeader
        title="AI search"
        icon="eye"
        description="See when AI assistants mention your business."
      />
      <VisibilityTool
        initial={run?.result ?? null}
        defaults={defaults}
        engines={{ claude: integrations.anthropic, grok: integrations.xai }}
        live={integrations.ai}
        llmsTxt={knowledge ? buildLlmsTxt(knowledge, workspace?.domain ?? null) : null}
        fixes={<AiFixesTool initial={fixes?.result ?? null} live={integrations.ai && Boolean(workspace)} />}
      />
    </div>
  );
}
