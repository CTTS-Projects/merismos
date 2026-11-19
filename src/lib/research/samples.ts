import { summarise, scoreAnswer } from "./visibility-score.ts";
import type { CompetitorResearch, CustomerResearch, VisibilityResult } from "./types.ts";

/**
 * Sample results shown when no Claude API key is configured, so each screen
 * can be explored. Every name is fictional and every result says "Sample".
 */

const now = () => new Date().toISOString();
const q = (itemId: string, quote: string) => ({ itemId, source: "sample-reviews.csv", quote, verified: true });

export function sampleCustomers(): CustomerResearch {
  return {
    mode: "development",
    createdAt: now(),
    saved: null,
    itemsRead: 120,
    itemsTotal: 120,
    sources: [{ name: "sample-reviews.csv", items: 120 }],
    complaints: [
      { title: "Setup takes too long", summary: "Teams expected to be live in a day and needed weeks of configuration.", mentions: 31, share: 0.26, quotes: [q("E14", "it took us almost three weeks to get the first workflow running")] },
      { title: "Reporting is hard to trust", summary: "Numbers differ from the CRM, so managers export to spreadsheets.", mentions: 22, share: 0.18, quotes: [q("E52", "the dashboard never matches what we see in the CRM")] },
      { title: "Support is slow at month end", summary: "Replies take days exactly when invoices are due.", mentions: 14, share: 0.12, quotes: [q("E77", "support goes quiet right when we need them at month end")] },
    ],
    reasonsToBuy: [
      { title: "Saves hours every week", summary: "Manual chasing and copy-paste disappear.", mentions: 38, share: 0.32, quotes: [q("E3", "we stopped spending Friday afternoons chasing late payments")] },
      { title: "Customers pay faster", summary: "Reminders go out on time without anyone remembering.", mentions: 27, share: 0.23, quotes: [q("E41", "our clients actually pay on time now because the reminders just happen")] },
      { title: "Easy for non-finance staff", summary: "Account managers can use it without training.", mentions: 16, share: 0.13, quotes: [q("E90", "even our account managers use it without asking finance for help")] },
    ],
    phrases: ["chasing late payments", "Friday afternoons", "month end", "matches the CRM", "without asking finance"],
    hooks: [
      { text: "Stop spending Friday afternoons chasing late payments", theme: "Saves hours every week", quote: q("E3", "we stopped spending Friday afternoons chasing late payments") },
      { text: "Reminders that just happen, so clients pay on time", theme: "Customers pay faster", quote: q("E41", "our clients actually pay on time now because the reminders just happen") },
      { text: "Numbers that finally match your CRM", theme: "Reporting is hard to trust", quote: q("E52", "the dashboard never matches what we see in the CRM") },
    ],
  };
}

export function sampleCompetitors(): CompetitorResearch {
  return {
    mode: "development",
    createdAt: now(),
    saved: null,
    you: "Sample Co",
    competitors: [
      {
        domain: "rival-one.example",
        name: "Rival One",
        positioning: "Accounts-receivable automation for mid-market finance teams.",
        primaryBuyer: "Finance director at a 200–1,000 person company",
        pricingModel: "Annual contract, priced per invoice volume",
        proof: [{ statement: "Claims 40% faster collections", quote: "customers collect 40% faster on average", sourceUrl: "https://rival-one.example/customers", verified: true }],
        strengths: ["Strong numeric proof on every page", "Clear buyer: the finance director"],
        gaps: ["No mention of setup time", "Nothing for teams without a finance department"],
        pagesRead: 4,
      },
      {
        domain: "rival-two.example",
        name: "Rival Two",
        positioning: "All-in-one billing for agencies.",
        primaryBuyer: "Agency owner",
        pricingModel: "Monthly plans from a free tier",
        proof: [{ statement: "Shows agency logos", quote: "trusted by 2,000 agencies", sourceUrl: "https://rival-two.example/", verified: true }],
        strengths: ["Self-serve free plan", "Agency-specific language"],
        gaps: ["No proof of faster payment", "Reporting barely mentioned"],
        pagesRead: 4,
      },
    ],
    differences: ["Sample Co is the only one promising same-day setup", "Rival One sells to finance; Sample Co to the people who chase invoices"],
    anglesToOwn: [{ angle: "Live the same day", why: "Neither competitor talks about setup time, and it's the top customer complaint in the category." }],
    avoid: ["Quoting collection-speed percentages you can't prove", "Copying Rival Two's agency wording"],
  };
}

export function sampleVisibility(): VisibilityResult {
  const you = { name: "Sample Co", domain: "sample.example" };
  const competitors = [{ name: "Rival One", domain: "rival-one.example" }, { name: "Rival Two", domain: "rival-two.example" }];
  const raw = [
    { question: "best tool to automate invoice reminders for a small agency", answer: "Popular options include Rival Two, which is built for agencies, and Sample Co, which focuses on fast setup.", citations: [{ url: "https://rival-two.example/", title: "Rival Two" }, { url: "https://sample.example/pricing", title: "Pricing" }] },
    { question: "how do I get clients to pay invoices on time", answer: "Send reminders before and after the due date, offer card payment, and use a tool such as Rival One to automate follow-ups.", citations: [{ url: "https://reviews.example/guide", title: "Guide to late payments" }] },
    { question: "Rival One vs Rival Two for accounts receivable", answer: "Rival One suits larger finance teams; Rival Two is aimed at agencies with simpler needs.", citations: [{ url: "https://rival-one.example/compare", title: "Compare" }] },
    { question: "software that chases late payments automatically", answer: "Sample Co and Rival One both send automatic reminders; Sample Co is quicker to set up.", citations: [{ url: "https://sample.example/", title: "Sample Co" }] },
  ];
  const answers = raw.map((answer) => scoreAnswer({ ...answer, engine: "claude" as const }, you, competitors));
  return {
    mode: "development",
    createdAt: now(),
    saved: null,
    brand: you.name,
    domain: you.domain,
    competitors: competitors.map((competitor) => competitor.name),
    engines: ["claude"],
    answers,
    summary: summarise(answers, you, competitors),
  };
}

export const SAMPLE_QUESTIONS = [
  "best tool to automate invoice reminders for a small agency",
  "how do I get clients to pay invoices on time",
  "Rival One vs Rival Two for accounts receivable",
  "software that chases late payments automatically",
];
