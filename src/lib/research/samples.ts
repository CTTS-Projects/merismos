import { schemaMarkup, type AiFixesResult, type FaqItem } from "./ai-fixes-rules.ts";
import type { CompetitorAdsResult } from "./competitor-ads-rules.ts";
import { summarise, scoreAnswer } from "./visibility-score.ts";
import type { CompetitorResearch, CustomerResearch, VisibilityResult } from "./types.ts";

/**
 * Sample results shown when no AI key is configured, so each screen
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

/** What page fixes for AI search look like, before an AI key is added. */
export function sampleAiFixes(): AiFixesResult {
  const faq: FaqItem[] = [
    { question: "How quickly can Sample Co be set up?", answer: "Most agencies connect their invoicing tool and send their first automatic reminder in under 15 minutes.", facts: ["Setup takes under 15 minutes for most agencies."] },
    { question: "Does Sample Co work with Xero and QuickBooks?", answer: "Yes. It reads open invoices from Xero and QuickBooks and stops reminding as soon as an invoice is paid.", facts: ["Works with Xero and QuickBooks."] },
  ];
  return {
    mode: "development",
    createdAt: now(),
    saved: null,
    company: "Sample Co",
    domain: "sample.example",
    pages: [
      {
        url: "https://sample.example/",
        title: "Sample Co: invoice reminders for agencies",
        question: "best tool to automate invoice reminders for a small agency",
        opening: "Sample Co sends polite, automatic reminders for unpaid invoices, so small agencies get paid without chasing. It works with Xero and QuickBooks, and most agencies are set up in under 15 minutes.",
        numbers: ["Set up in under 15 minutes", "Publish: the average days-to-pay before and after using Sample Co"],
        author: "Show the founder's name and role under the opening, linked to a short about page.",
        other: "Add a comparison table with Rival One and Rival Two, using only what each publicly states.",
        facts: ["Setup takes under 15 minutes for most agencies.", "Works with Xero and QuickBooks."],
        backed: true,
      },
      {
        url: "https://sample.example/pricing",
        title: "Pricing",
        question: "how much does invoice reminder software cost",
        opening: "Sample Co costs a flat monthly fee with no charge per invoice. Every plan includes automatic reminders, Xero and QuickBooks sync, and a free trial.",
        numbers: ["Publish: the price of each plan as a number, not only on the sign-up page"],
        author: "Name who answers billing questions, with a direct email.",
        other: "Answer \"Is there a contract?\" in one sentence near the top.",
        facts: [],
        backed: false,
      },
    ],
    faq,
    schema: schemaMarkup({ company: "Sample Co", domain: "sample.example", description: "Automatic invoice reminders for small agencies.", faq }),
    basedOn: ["2 pages from your website", "2 approved facts", "2 questions where AI didn't name you"],
  };
}

/** What competitors' live ads look like before an AI key is added. */
export function sampleCompetitorAds(): CompetitorAdsResult {
  const ad = (id: string, pageName: string, title: string, body: string, days: number) => ({
    id,
    pageName,
    bodies: [body],
    titles: [title],
    descriptions: [],
    startedAt: new Date(Date.now() - days * 86_400_000).toISOString(),
    platforms: ["facebook", "instagram"],
    libraryUrl: `https://www.facebook.com/ads/library/?id=${id}`,
    days,
  });
  return {
    mode: "development",
    createdAt: now(),
    saved: null,
    checkedAt: now(),
    competitors: [
      { name: "Rival One", page: "Rival One", ads: [ad("1001", "Rival One", "Accounts receivable, automated", "Finance teams cut days-to-pay with Rival One. Book a demo.", 142), ad("1002", "Rival One", "See it in 20 minutes", "A guided demo for finance leaders.", 21)] },
      { name: "Rival Two", page: "Rival Two", ads: [ad("2001", "Rival Two", "Built for agencies", "Stop chasing invoices. Rival Two sends reminders for you.", 63)] },
    ],
    themes: [
      { competitor: "Rival One", saying: "Speaks to finance teams and pushes a demo; the message is speed of payment.", longest: "Cut days-to-pay" },
      { competitor: "Rival Two", saying: "Speaks to agencies about not chasing invoices by hand.", longest: "Stop chasing invoices" },
    ],
    gaps: ["Neither says how quickly you can be set up: your 15-minute setup is yours to own.", "Neither mentions keeping the client relationship friendly."],
  };
}
