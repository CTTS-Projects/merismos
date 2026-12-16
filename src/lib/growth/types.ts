import type { Citation, RunMeta } from "../research/types.ts";

/** Shapes for the Content and Best-seller plan screens. */

// --- Content: what's working, then pieces made for you ----------------------

/** "make": worth making your own version; "maybe": could work with care; "skip": not for this business. Missing on older runs. */
export type ContentFit = "make" | "maybe" | "skip";
export type TrendItem = { title: string; platform: string; what: string; whyItWorks: string; link: string | null; fit?: ContentFit; borrow?: string };
export type CompetitorPost = { competitor: string; platform: string; what: string; angle: string; whyItWorks: string; link: string | null; fit?: ContentFit; borrow?: string };

/** "Make one like this": your own versions of a trending or competitor post. */
export type LikeThisSource = { kind: "trend" | "competitor"; index: number; title: string; platform: string };
export type LikeThisVersion = { channel: string; format: string; hook: string; body: string; callToAction: string; borrowed: string; claimsUsed: string[]; unapproved: string[]; tooClose: boolean };
export type LikeThisResult = RunMeta & { contentRunId: string | null; source: LikeThisSource; versions: LikeThisVersion[] };
export type FormatIdea = { name: string; why: string };

/** The one piece made for your product, riding what's working now. */
export type HeroPiece = {
  title: string;
  channel: string;
  format: string;
  hook: string;
  body: string;
  callToAction: string;
  ridesOn: string;
  whyItShouldWork: string;
  claimsUsed: string[];
  unapproved: string[];
};

/** A piece built around the hero, for one channel. */
export type ContentPiece = { channel: string; format: string; title: string; body: string; claimsUsed: string[]; unapproved: string[] };

/** Where the search looks. Kept with the result so the screen remembers it. */
export const CONTENT_PLATFORMS = ["X", "LinkedIn", "Instagram", "TikTok", "YouTube", "Facebook", "Blogs and news"] as const;
export type ContentPlatform = (typeof CONTENT_PLATFORMS)[number];
export type ContentFilters = { competitors: string[]; platforms: ContentPlatform[]; days: 7 | 30 | 90 };

export type ContentResearch = RunMeta & {
  company: string;
  focus: string;
  filters?: ContentFilters;
  trends: TrendItem[];
  competitorPosts: CompetitorPost[];
  formats: FormatIdea[];
  hero: HeroPiece;
  pieces: ContentPiece[];
  plan: { day: string; channel: string; piece: string }[];
  sources: Citation[];
};

// --- Best-seller plan -------------------------------------------------------

export type ReadinessItem = { key: string; label: string; done: boolean; href: string; detail: string };

export type BestSellerPlan = RunMeta & {
  company: string;
  promise: { line: string; why: string };
  bestCustomers: { who: string; why: string };
  offer: { idea: string; why: string }[];
  proof: { what: string; source: string }[];
  objections: { objection: string; answer: string }[];
  channels: { channel: string; why: string; nextStep: string }[];
  pricing: { idea: string; why: string }[];
  thisWeek: { action: string; why: string; where: string }[];
  /** What the plan was built from, so the reader knows how much to trust it. */
  basedOn: string[];
};
