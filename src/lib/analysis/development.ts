import type { AnalysisResult } from "./types.ts";

/** Sample result used when no Claude API key is configured, so the flow can be explored offline. */
export function developmentAnalysis(domain: string): AnalysisResult {
  const companyName = domain
    .split(".")[0]
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  return {
    mode: "development",
    domain,
    companyName,
    summary: `${companyName} appears to sell a specialised business solution. This is sample output: add a Claude API key to analyse the real website.`,
    positioning: "Sample positioning statement.",
    primaryBuyer: "Founder or growth lead at a lean B2B company",
    problem: "Acquisition is founder-led and hard to repeat",
    outcome: "A repeatable, measured pipeline",
    salesMotion: "Founder-led, demo or consultation",
    facts: [
      { label: "Offer", value: "B2B software or professional service", confidence: 88, basis: "inference" },
      { label: "Sales motion", value: "Founder-led, demo or consultation", confidence: 82, basis: "inference" },
      { label: "Best proof", value: "Visible customer outcomes and case material", confidence: 76, basis: "inference" },
    ],
    claims: [],
    neverClaim: ["Guaranteed meetings or revenue"],
    segments: [
      { name: "Founder-led B2B SaaS", fit: 92, companies: "18.4k", reason: "High pain, short authority chain", whyItFits: [], risks: [], angle: "" },
      { name: "Digital product studios", fit: 86, companies: "12.6k", reason: "Strong proof, uneven project pipeline", whyItFits: [], risks: [], angle: "" },
      { name: "RevOps consultancies", fit: 81, companies: "4.3k", reason: "High readiness, agency expansion path", whyItFits: [], risks: [], angle: "" },
    ],
    message: {
      subject: `${companyName}'s next growth experiment`,
      body: `Hi {{first_name}},\n\nNoticed ${companyName} has strong proof on the site, but the path from that proof to a repeatable pipeline still looks founder-led.\n\nMerismos turns those customer results into a governed outbound experiment, then shows which activity creates qualified pipeline—not just replies.\n\nWorth mapping one segment together?`,
      supported: 3,
      inferred: 1,
    },
    pages: [],
    saved: null,
  };
}
