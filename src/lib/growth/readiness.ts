import type { AdsCheck } from "../ads/types.ts";
import type { CompetitorResearch, CustomerResearch, TrackingResult, VisibilityResult } from "../research/types.ts";
import type { ContentResearch, ReadinessItem } from "./types.ts";

/** What the Best-seller plan is built from, the readiness checklist, and the evidence written out. Pure. */

export type PlanInputs = {
  company: string;
  summary: string;
  buyer: string;
  segments: string[];
  approvedClaims: string[];
  neverClaim: string[];
  profileApproved: boolean;
  customers: CustomerResearch | null;
  competitors: CompetitorResearch | null;
  visibility: VisibilityResult | null;
  tracking: TrackingResult | null;
  ads: AdsCheck[];
  content: ContentResearch | null;
};

/** What's in place to sell well, one tick per item. Pure. */
export function readiness(inputs: PlanInputs): ReadinessItem[] {
  const results = inputs.ads.reduce((sum, check) => sum + check.summary.leads + check.summary.purchases, 0);
  const highTracking = inputs.tracking?.issues.filter((issue) => issue.severity === "high").length ?? null;
  const mention = inputs.visibility?.summary.mentionRate ?? null;
  return [
    { key: "profile", label: "Business profile approved", done: inputs.profileApproved, href: "/knowledge", detail: inputs.profileApproved ? "Everything else builds on it." : "Check what we learned and approve it." },
    { key: "facts", label: "At least 3 approved facts to sell with", done: inputs.approvedClaims.length >= 3, href: "/knowledge", detail: `${inputs.approvedClaims.length} approved so far.` },
    { key: "customers", label: "Know why customers buy", done: Boolean(inputs.customers?.reasonsToBuy.length), href: "/customers", detail: inputs.customers ? `${inputs.customers.itemsRead} reviews or notes read.` : "Add reviews or notes from customers." },
    { key: "competitors", label: "An angle competitors don't own", done: Boolean(inputs.competitors?.anglesToOwn.length), href: "/competitors", detail: inputs.competitors?.anglesToOwn[0]?.angle ?? "Compare your competitors." },
    { key: "visibility", label: "AI assistants recommend you", done: mention !== null && mention >= 0.3, href: "/visibility", detail: mention === null ? "Run the AI search check." : `Named in ${Math.round(mention * 100)}% of answers.` },
    { key: "tracking", label: "Website counts sign-ups correctly", done: highTracking === 0, href: "/tracking", detail: highTracking === null ? "Run the website check." : highTracking === 0 ? "No serious problems found." : `${highTracking} serious problem${highTracking === 1 ? "" : "s"} to fix.` },
    { key: "ads", label: "Ads bringing in results", done: results > 0, href: "/ads", detail: inputs.ads.length ? `${results.toLocaleString("en-US")} results in 30 days.` : "Connect your ads." },
    { key: "content", label: "Content riding what's trending", done: Boolean(inputs.content), href: "/content", detail: inputs.content ? inputs.content.hero.title : "Find what's working and make your first piece." },
  ];
}

function lines(items: string[], empty: string): string {
  return items.length ? items.map((item) => `- ${item}`).join("\n") : empty;
}

/** The evidence, written out for the prompt. Exported for tests. */
export function evidence(inputs: PlanInputs): { text: string; basedOn: string[] } {
  const basedOn: string[] = ["Your business profile"];
  const parts = [
    `Business: ${inputs.company}\nWhat it sells: ${inputs.summary || "not given"}\nWho buys: ${inputs.buyer || "not given"}\nCustomer groups: ${inputs.segments.join(", ") || "not given"}`,
    `Approved facts:\n${lines(inputs.approvedClaims, "- (none approved yet)")}`,
    `Never say:\n${lines(inputs.neverClaim, "- (nothing listed)")}`,
  ];
  if (inputs.customers) {
    basedOn.push(`${inputs.customers.itemsRead} customer reviews and notes`);
    parts.push(`Why customers buy:\n${lines(inputs.customers.reasonsToBuy.slice(0, 5).map((theme) => `${theme.title} (${theme.mentions} mentions): ${theme.summary}`), "- (none found)")}`);
    parts.push(`Complaints:\n${lines(inputs.customers.complaints.slice(0, 5).map((theme) => `${theme.title} (${theme.mentions} mentions): ${theme.summary}`), "- (none found)")}`);
    parts.push(`Customers' own words:\n${lines(inputs.customers.hooks.slice(0, 8).map((hook) => hook.text), "- (none)")}`);
  }
  if (inputs.competitors) {
    basedOn.push(`${inputs.competitors.competitors.length} competitors compared`);
    parts.push(`Competitors:\n${lines(inputs.competitors.competitors.filter((item) => !item.error).map((item) => `${item.name}: ${item.positioning} Pricing: ${item.pricingModel || "unknown"}.`), "- (none)")}`);
    parts.push(`Angles competitors leave open:\n${lines(inputs.competitors.anglesToOwn.map((angle) => `${angle.angle}: ${angle.why}`), "- (none)")}`);
  }
  if (inputs.visibility) {
    basedOn.push("The AI search check");
    const summary = inputs.visibility.summary;
    parts.push(`AI search: named in ${Math.round(summary.mentionRate * 100)}% of answers. Brands named most: ${summary.brands.slice(0, 5).map((brand) => `${brand.name} ${Math.round(brand.mentionRate * 100)}%`).join(", ")}. Questions where competitors are named instead: ${summary.gaps.slice(0, 4).map((gap) => gap.question).join("; ") || "none"}.`);
  }
  for (const check of inputs.ads) {
    basedOn.push(`${check.platform === "meta" ? "Facebook and Instagram" : check.platform === "google" ? "Google" : check.platform === "tiktok" ? "TikTok" : check.platform === "linkedin" ? "LinkedIn" : check.platform === "microsoft" ? "Microsoft" : "X"} ad results`);
    const best = [...check.campaigns].filter((c) => c.leads > 0).sort((a, b) => a.spend / a.leads - b.spend / b.leads)[0];
    parts.push(`Ads on ${check.platform}: ${check.currency} ${Math.round(check.summary.spend)} spent in ${check.days} days, ${check.summary.leads} results${check.summary.costPerLead ? `, ${check.currency} ${check.summary.costPerLead.toFixed(2)} each` : ""}.${best ? ` Cheapest results: "${best.name}" at ${check.currency} ${(best.spend / best.leads).toFixed(2)} each.` : ""}`);
  }
  if (inputs.ads[0]?.sales) {
    const sales = inputs.ads[0].sales;
    parts.push(`HubSpot, last ${sales.days} days: ${sales.newContacts} new contacts (${sales.fromPaidSocial} from paid social), ${sales.wonDeals} deals won.`);
  }
  if (inputs.content) {
    basedOn.push("What's trending in your market");
    parts.push(`Trending now:\n${lines(inputs.content.trends.slice(0, 4).map((trend) => `${trend.title} (${trend.platform}): ${trend.whyItWorks}`), "- (none)")}`);
  }
  return { text: parts.join("\n\n"), basedOn };
}

