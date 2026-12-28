import { STEPS } from "./steps.ts";

export type SearchResult = {
  title: string;
  href: string;
  description: string;
  keywords?: string;
};

export const SEARCH_PAGES: SearchResult[] = [
  { title: "Business facts", href: "/knowledge#facts", description: "Review claims, source quotes and approvals", keywords: "proof evidence claims true not true approve verify" },
  { title: "Business profile", href: "/knowledge", description: "What you sell, who buys and how you sell", keywords: "company business twin profile facts" },
  { title: "Your business", href: "/your-business", description: "Open the six setup steps", keywords: "onboarding checklist" },
  { title: "Business settings and people", href: "/business", description: "Rename a business, invite teammates and manage access", keywords: "members owners editors permissions" },
  { title: "Home", href: "/", description: "See your next step and recent results", keywords: "dashboard overview" },
  { title: "Ads", href: "/ads", description: "Connect ad accounts, review campaigns and write drafts", keywords: "facebook instagram meta google linkedin microsoft bing tiktok x pause budget" },
  { title: "Outreach", href: "/outreach", description: "Find contacts, draft emails and review replies", keywords: "instantly apollo cal.com prospects send inbox meetings unsubscribe suppression" },
  { title: "Agent", href: "/agent", description: "Review tasks, set rules, or stop the agent", keywords: "automation activity limits audit" },
  ...STEPS.filter((step) => step.key !== "business").map((step) => ({
    title: step.label, href: step.href, description: step.title, keywords: step.why,
  })),
  { title: "Landing pages", href: "/pages", description: "Build and publish versions of a page", keywords: "split test conversions leads" },
  { title: "Follow-up emails", href: "/pages/follow-up", description: "Write a sequence for new landing page leads", keywords: "nurture autoresponder" },
  { title: "SEO pages", href: "/pages/seo", description: "Create pages for search and check Search Console", keywords: "google sitemap csv keywords" },
  { title: "Video ads", href: "/ads/video", description: "Write scripts and export a video", keywords: "mp4 voiceover creative" },
  { title: "Content", href: "/content", description: "Find trends, draft posts, or make one like this", keywords: "social viral calendar competitors copy" },
  { title: "Brand kit", href: "/brand", description: "Set your logo, colours, fonts and tone of voice", keywords: "branding identity style" },
  { title: "Publicity", href: "/publicity", description: "Write a press release or build a media kit", keywords: "pr journalists pitches press" },
  { title: "Best-seller plan", href: "/best-seller", description: "Choose who to sell to and what to try next", keywords: "strategy offer pricing readiness" },
  { title: "Test calculator", href: "/planner", description: "Estimate the sample size for an A/B test", keywords: "experiment traffic confidence" },
  { title: "Help", href: "/guide", description: "Get answers to common product questions", keywords: "how do i help guide docs support cost pricing" },
  { title: "How to approve business facts", href: "/guide#find-business-facts", description: "Learn where to review, approve and reject claims", keywords: "how do i find facts needs your ok" },
];

function normalize(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function searchWorkspace(items: SearchResult[], query: string, limit: number): SearchResult[] {
  const words = normalize(query).split(" ").filter((word) => word && !["how", "do", "i", "where", "can", "the", "to", "my", "a", "find"].includes(word));
  const phrase = words.join(" ");
  if (!phrase) return [];

  return items.flatMap((item) => {
    const title = normalize(item.title);
    const details = normalize(`${item.description} ${item.keywords ?? ""}`);
    if (!words.every((word) => title.includes(word) || details.includes(word))) return [];
    const rank = title === phrase ? 5 : title.startsWith(phrase) ? 4 : title.includes(phrase) ? 3 : details.includes(phrase) ? 2 : 1;
    return [{ item, rank }];
  }).sort((a, b) => b.rank - a.rank).slice(0, limit).map(({ item }) => item);
}
