import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { VisibilityTool } from "@/components/research/visibility-tool";
import { getKnowledge } from "@/lib/data/knowledge";
import { getInputs, latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { buildLlmsTxt } from "@/lib/research/llms-txt";
import { SAMPLE_QUESTIONS } from "@/lib/research/samples";
import type { CompetitorResearch, VisibilityResult } from "@/lib/research/types";

export const metadata: Metadata = { title: "AI visibility" };

export default async function VisibilityPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const integrations = integrationStatus();

  const [run, questions, knowledge, competitors] = workspace
    ? await Promise.all([
        latestRun<VisibilityResult>(workspace.id, "visibility"),
        getInputs(workspace.id, "questions"),
        getKnowledge(workspace.id),
        latestRun<CompetitorResearch>(workspace.id, "competitors"),
      ])
    : [null, [], null, null];

  const defaults = {
    brand: run?.result.brand ?? knowledge?.twin.companyName ?? (workspace ? "" : "Sample Co"),
    domain: run?.result.domain ?? workspace?.domain ?? (workspace ? "" : "sample.example"),
    competitors: run?.result.competitors ?? competitors?.result.competitors.map((competitor) => competitor.name) ?? (workspace ? [] : ["Rival One", "Rival Two"]),
    questions: questions.length ? questions : workspace ? [] : SAMPLE_QUESTIONS,
  };

  return (
    <div className="page research-page">
      <PageHeader
        eyebrow="AI-answer visibility"
        title="Do AI assistants recommend you?"
        description="Buyers now ask ChatGPT, Claude and Perplexity what to buy. This asks them your buyers' real questions every week and records who gets named and which sites get cited."
      />
      <VisibilityTool
        initial={run?.result ?? null}
        defaults={defaults}
        engines={{ claude: integrations.anthropic, chatgpt: integrations.openai, perplexity: integrations.perplexity }}
        live={integrations.anthropic}
        llmsTxt={knowledge ? buildLlmsTxt(knowledge, workspace?.domain ?? null) : null}
      />
    </div>
  );
}
