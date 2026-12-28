import { getKnowledge, type ClaimRecord } from "@/lib/data/knowledge";
import { getViewer } from "@/lib/data/viewer";
import { searchWorkspace, type SearchResult } from "@/lib/workspace-search";

const headers = { "Cache-Control": "private, no-store" };
const factLabels: Record<ClaimRecord["status"], string> = {
  approved: "Approved",
  inferred: "Needs your OK",
  disputed: "Not true",
  expired: "Out of date",
};

export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 120);
  const viewer = await getViewer();
  if (viewer.mode === "signed-out") return Response.json({ error: "Sign in to search business facts." }, { status: 401, headers });

  if (viewer.mode !== "live" || !viewer.workspace || viewer.setupNeeded || query.length < 2) {
    return Response.json({ facts: [] }, { headers });
  }

  const knowledge = await getKnowledge(viewer.workspace.id);
  const items: SearchResult[] = (knowledge?.claims ?? []).map((claim) => ({
    title: claim.statement,
    description: factLabels[claim.status],
    href: `/knowledge#fact-${claim.id}`,
  }));
  return Response.json({ facts: searchWorkspace(items, query, 6) }, { headers });
}
