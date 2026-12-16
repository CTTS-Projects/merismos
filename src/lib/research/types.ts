/** Shared shapes for the Phase 2 research tools. */

import type { Citation, Provider, Usage } from "../ai/core.ts";

export type { Citation, Usage };

export type ResearchKind = "customers" | "competitors" | "visibility" | "tracking" | "report" | "ads" | "ad_drafts" | "content" | "best_seller" | "outreach_emails" | "outreach_replies" | "agent" | "ai_fixes" | "landing_page" | "follow_ups" | "competitor_ads" | "video_scripts" | "voiceover" | "seo_pages" | "content_like" | "brand_voice" | "press_release" | "media_list";

export type RunMeta = {
  mode: "live" | "development";
  createdAt: string;
  saved: { runId: string } | null;
  saveNote?: string;
  usage?: Usage;
};

export type ResearchEvent<T> = { type: "progress"; message: string } | { type: "result"; result: T } | { type: "error"; message: string };

// --- Customer research ------------------------------------------------------

export type EvidenceItem = { id: string; source: string; text: string; rating: number | null };
export type EvidenceQuote = { itemId: string; source: string; quote: string; verified: boolean };
export type CustomerTheme = { title: string; summary: string; mentions: number; share: number; quotes: EvidenceQuote[] };
export type CustomerHook = { text: string; theme: string; quote: EvidenceQuote | null };

export type CustomerResearch = RunMeta & {
  itemsRead: number;
  itemsTotal: number;
  sources: { name: string; items: number }[];
  complaints: CustomerTheme[];
  reasonsToBuy: CustomerTheme[];
  phrases: string[];
  hooks: CustomerHook[];
};

// --- Competitor research ----------------------------------------------------

export type CompetitorProof = { statement: string; quote: string; sourceUrl: string | null; verified: boolean };

export type CompetitorProfile = {
  domain: string;
  name: string;
  positioning: string;
  primaryBuyer: string;
  pricingModel: string;
  proof: CompetitorProof[];
  strengths: string[];
  gaps: string[];
  pagesRead: number;
  error?: string;
};

export type CompetitorResearch = RunMeta & {
  you: string;
  competitors: CompetitorProfile[];
  differences: string[];
  anglesToOwn: { angle: string; why: string }[];
  avoid: string[];
};

// --- AI-answer visibility ---------------------------------------------------

/** The AI assistants an AI search check can ask. */
export type Engine = Provider;

export type VisibilityAnswer = {
  question: string;
  engine: Engine;
  answer: string;
  citations: Citation[];
  mentioned: string[];
  youMentioned: boolean;
  youCited: boolean;
  error?: string;
};

export type VisibilitySummary = {
  answers: number;
  mentionRate: number;
  citationRate: number;
  byEngine: { engine: Engine; answers: number; mentionRate: number; citationRate: number }[];
  brands: { name: string; mentionRate: number; isYou: boolean }[];
  topDomains: { domain: string; citations: number; isYou: boolean }[];
  gaps: { question: string; engine: Engine; competitors: string[] }[];
};

export type VisibilityResult = RunMeta & {
  brand: string;
  domain: string;
  competitors: string[];
  engines: Engine[];
  answers: VisibilityAnswer[];
  summary: VisibilitySummary;
};

// --- Tracking check ---------------------------------------------------------

export type TagCategory = "tag-manager" | "analytics" | "ads" | "consent" | "crm" | "product";

export type TagFinding = { id: string; label: string; category: TagCategory; ids: string[]; loads: number };

export type TrackingIssue = { severity: "high" | "medium" | "low"; title: string; detail: string };

export type TrackingResult = RunMeta & {
  url: string;
  reader: "firecrawl" | "basic";
  pagesChecked: { url: string; ok: boolean }[];
  tags: TagFinding[];
  checks: { label: string; ok: boolean; detail: string }[];
  issues: TrackingIssue[];
};

// --- Weekly report ----------------------------------------------------------

export type ReportLabel = "observed" | "attributed" | "causal" | "suggestion";

export type DeliveryKind = "email" | "slack" | "teams" | "google_chat";

/** Whether the summary reached one of the places the workspace chose. */
export type DeliveryResult = { kind: DeliveryKind; label: string; sent: boolean; error?: string };

export type WeeklyReport = RunMeta & {
  weekOf: string;
  headline: string;
  sections: { title: string; items: { text: string; label: ReportLabel }[] }[];
  nextTest: { title: string; why: string };
  /** Older summaries only: the single app-wide Slack link used before per-workspace destinations. */
  slack: { sent: boolean; error?: string } | null;
  deliveries?: DeliveryResult[];
  deliveryNote?: string;
};
