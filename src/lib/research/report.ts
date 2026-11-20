import * as z from "zod/v4";
import { generate } from "@/lib/ai";
import type { AdsCheck } from "@/lib/ads/types";
import type { KnowledgeData } from "@/lib/data/knowledge";
import { engineName } from "./visibility.ts";
import type { CompetitorResearch, CustomerResearch, ReportLabel, TrackingResult, Usage, VisibilityResult, WeeklyReport } from "./types.ts";

/**
 * The Monday report: what changed, labelled observed / attributed / causal /
 * suggestion, and one next test. The numbers come from stored runs; the AI
 * only writes the headline and picks the next test, and falls back to a
 * plain rule if it isn't available.
 */

export type ReportInputs = {
  knowledge: KnowledgeData | null;
  visibility: VisibilityResult | null;
  previousVisibility: VisibilityResult | null;
  customers: CustomerResearch | null;
  competitors: CompetitorResearch | null;
  tracking: TrackingResult | null;
  ads?: AdsCheck | null;
};

type Section = WeeklyReport["sections"][number];

const percent = (value: number) => `${Math.round(value * 100)}%`;

export function composeReport(inputs: ReportInputs): { sections: Section[]; nextTest: WeeklyReport["nextTest"]; headline: string } {
  const sections: Section[] = [];
  const item = (text: string, label: ReportLabel) => ({ text, label });

  if (inputs.knowledge) {
    const { twin, claims } = inputs.knowledge;
    const approved = claims.filter((claim) => claim.status === "approved").length;
    const waiting = claims.filter((claim) => claim.status === "inferred").length;
    sections.push({
      title: "Your business",
      items: [
        item(`Your business profile ${twin.status === "approved" ? "is approved" : "is waiting for your OK"}.`, "observed"),
        item(`${approved} fact${approved === 1 ? "" : "s"} approved for marketing; ${waiting} waiting for your OK.`, "observed"),
      ],
    });
  }

  if (inputs.visibility) {
    const now = inputs.visibility.summary;
    const before = inputs.previousVisibility?.summary;
    const change = before ? Math.round((now.mentionRate - before.mentionRate) * 100) : null;
    const items = [
      item(
        `Named in ${percent(now.mentionRate)} of ${now.answers} AI answers${change === null ? "" : ` (${change >= 0 ? "+" : ""}${change} points since the previous run)`}. Your site was cited in ${percent(now.citationRate)}.`,
        "observed",
      ),
    ];
    const gap = now.gaps[0];
    if (gap) items.push(item(`${engineName(gap.engine)} named ${gap.competitors.join(", ")} but not you for "${gap.question}".`, "observed"));
    const topSource = now.topDomains.find((domain) => !domain.isYou);
    if (topSource) items.push(item(`Most-cited source: ${topSource.domain} (${topSource.citations} answers).`, "observed"));
    sections.push({ title: "AI visibility", items });
  }

  if (inputs.customers) {
    const research = inputs.customers;
    const items = [];
    const complaint = research.complaints[0];
    const reason = research.reasonsToBuy[0];
    if (complaint) items.push(item(`Most common complaint: ${complaint.title} (at least ${complaint.mentions} of ${research.itemsRead} items).`, "observed"));
    if (reason) items.push(item(`Top reason to buy: ${reason.title} (at least ${reason.mentions} items).`, "observed"));
    if (research.hooks[0]) items.push(item(`Hook to test: "${research.hooks[0].text}"`, "suggestion"));
    if (items.length) sections.push({ title: "Customers", items });
  }

  if (inputs.competitors) {
    const research = inputs.competitors;
    const items = [item(`${research.competitors.filter((competitor) => !competitor.error).length} competitors compared.`, "observed")];
    if (research.anglesToOwn[0]) items.push(item(`Angle to own: ${research.anglesToOwn[0].angle}.`, "suggestion"));
    sections.push({ title: "Competitors", items });
  }

  if (inputs.ads) {
    const { summary, findings, sales, currency, days } = inputs.ads;
    const money = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 });
    const items = [item(`${money.format(summary.spend)} spent on Facebook and Instagram ads in the last ${days} days.`, "observed")];
    if (summary.leads > 0) items.push(item(`Facebook counts ${summary.leads} leads, about ${money.format(summary.costPerLead ?? 0)} each.`, "attributed"));
    const urgent = findings.find((finding) => finding.severity === "high");
    if (urgent) items.push(item(`${urgent.title}: ${urgent.campaignName}.`, "observed"));
    sections.push({ title: "Ads", items });
    if (sales) {
      const salesItems = [item(`${sales.newContacts} new contacts in HubSpot, ${sales.fromPaidSocial} from paid social.`, "observed")];
      if (sales.wonDeals > 0) salesItems.push(item(`${sales.wonDeals} deals won. Ad spend per deal won: ${money.format(summary.spend / sales.wonDeals)}.`, "observed"));
      sections.push({ title: "Sales", items: salesItems });
    }
  }

  if (inputs.tracking) {
    const high = inputs.tracking.issues.filter((issue) => issue.severity === "high");
    sections.push({
      title: "Tracking",
      items: high.length
        ? high.map((issue) => item(`${issue.title}.`, "observed"))
        : [item(`No high-priority tracking issues on ${inputs.tracking.url}.`, "observed")],
    });
  }

  return { sections, nextTest: ruleNextTest(inputs), headline: ruleHeadline(inputs, sections) };
}

function ruleNextTest(inputs: ReportInputs): WeeklyReport["nextTest"] {
  const trackingIssue = inputs.tracking?.issues.find((issue) => issue.severity === "high");
  if (trackingIssue) return { title: `Fix tracking first: ${trackingIssue.title.toLowerCase()}`, why: "Every test after this one is judged on these numbers, so they have to be right first." };
  const adFix = inputs.ads?.findings.find((finding) => finding.severity === "high");
  if (adFix) return { title: `Pause "${adFix.campaignName}"`, why: adFix.detail };
  const gap = inputs.visibility?.summary.gaps[0];
  if (gap) return { title: `Write the best answer on your site to "${gap.question}"`, why: `AI assistants name ${gap.competitors.join(", ")} for this and not you. A direct answer, original numbers and a named author are what cited pages have in common.` };
  const hook = inputs.customers?.hooks[0];
  if (hook) return { title: `Test "${hook.text}" against your current headline`, why: "It uses customers' own words for the problem they mention most." };
  if (!inputs.knowledge) return { title: "Read your website (step 1)", why: "Everything else builds on your business profile." };
  if (!inputs.customers) return { title: "Add customer reviews or notes (step 2)", why: "Customers' own words make the best ads and emails, and show what to fix first." };
  if (!inputs.ads) return { title: "Connect your Facebook ads", why: "Then this summary can show what each campaign costs, what it brings in and what to change." };
  return { title: "Check which AI assistants recommend you (step 4)", why: "Buyers increasingly ask AI for recommendations; this shows where competitors get named instead of you." };
}

function ruleHeadline(inputs: ReportInputs, sections: Section[]): string {
  if (sections.length === 0) return "Nothing to report yet: run the research tools to start the weekly report.";
  if (inputs.visibility) return `You were named in ${percent(inputs.visibility.summary.mentionRate)} of AI answers this week.`;
  return `This week's summary across ${sections.length} area${sections.length === 1 ? "" : "s"}.`;
}

const WriterSchema = z.object({
  headline: z.string().describe("One plain sentence, under 20 words, stating the most important change"),
  nextTest: z.object({ title: z.string().describe("The single next test to run, as an instruction"), why: z.string().describe("One or two sentences, citing the numbers") }),
});

/** Optional: the AI writes the headline and picks the next test from the composed sections. */
export async function writeHeadline(sections: Section[], fallback: { headline: string; nextTest: WeeklyReport["nextTest"] }): Promise<{ headline: string; nextTest: WeeklyReport["nextTest"]; usage?: Usage }> {
  if (sections.length === 0) return fallback;
  try {
    const { data, usage } = await generate({
      schema: WriterSchema,
      name: "weekly_headline",
      system:
        "You write the Monday growth report for a small business owner with no marketing background. Use only the facts given. Never state that something caused a change unless an item is labelled causal. Plain everyday words, no jargon (say \"business profile\" and \"facts\", never \"Business Twin\" or \"claims\"), no hype. The next test must be one concrete action they can take this week in Merismos; if there's little data, it's the next unfinished step (add customer reviews, compare competitors, check AI search, connect Facebook ads).",
      prompt: `This week's facts:\n${JSON.stringify(sections, null, 1)}\n\nWrite the headline and choose the one next test.`,
      effort: "low",
      maxTokens: 1500,
    });
    return { ...data, usage };
  } catch {
    return fallback;
  }
}

/** Posts the report to a Slack incoming webhook. */
export async function postToSlack(webhook: string, report: Pick<WeeklyReport, "headline" | "sections" | "nextTest" | "weekOf">): Promise<{ sent: boolean; error?: string }> {
  const lines = report.sections.map((section) => `*${section.title}*\n${section.items.map((entry) => `• ${entry.text} _(${entry.label})_`).join("\n")}`);
  const body = {
    text: report.headline,
    blocks: [
      { type: "header", text: { type: "plain_text", text: `Merismos weekly report · ${report.weekOf}` } },
      { type: "section", text: { type: "mrkdwn", text: `*${report.headline}*` } },
      ...lines.map((text) => ({ type: "section", text: { type: "mrkdwn", text: text.slice(0, 2900) } })),
      { type: "section", text: { type: "mrkdwn", text: `*Next test:* ${report.nextTest.title}\n${report.nextTest.why}` } },
    ],
  };
  try {
    const response = await fetch(webhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return { sent: false, error: `Slack returned ${response.status}: ${(await response.text()).slice(0, 120)}` };
    return { sent: true };
  } catch {
    return { sent: false, error: "Couldn't reach Slack." };
  }
}

export function weekOf(date = new Date()): string {
  const monday = new Date(date);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}
