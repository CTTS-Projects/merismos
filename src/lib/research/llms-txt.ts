import type { KnowledgeData } from "@/lib/data/knowledge";

/** A plain llms.txt from the approved Business Twin: what you are, key pages, approved facts. */
export function buildLlmsTxt(knowledge: KnowledgeData, domain: string | null): string | null {
  const { twin, claims } = knowledge;
  const approved = claims.filter((claim) => claim.status === "approved");
  if (twin.status !== "approved" && approved.length === 0) return null;

  const pages = new Map<string, string>();
  if (domain) pages.set(`https://${domain}/`, `${twin.companyName} home`);
  for (const claim of claims) {
    if (claim.source && !pages.has(claim.source.url)) pages.set(claim.source.url, claim.source.title ?? claim.source.url);
  }

  const lines = [`# ${twin.companyName}`, "", `> ${twin.summary ?? twin.positioning ?? ""}`.trim(), ""];
  if (twin.positioning && twin.positioning !== twin.summary) lines.push(twin.positioning, "");
  if (twin.primaryBuyer) lines.push(`Built for: ${twin.primaryBuyer}.`, "");
  if (pages.size) {
    lines.push("## Key pages", "");
    for (const [url, title] of [...pages.entries()].slice(0, 12)) lines.push(`- [${title}](${url})`);
    lines.push("");
  }
  if (approved.length) {
    lines.push("## Facts", "");
    for (const claim of approved.slice(0, 15)) lines.push(`- ${claim.statement}${claim.source ? ` ([source](${claim.source.url}))` : ""}`);
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}
