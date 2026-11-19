/** Shared shapes for the Phase 2 research tools. */

export type ResearchKind = "customers" | "competitors" | "visibility" | "tracking" | "report";

export type Usage = { model: string; inputTokens: number; outputTokens: number; searches: number; costUsd: number };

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

export type Engine = "claude" | "chatgpt" | "perplexity";

export type Citation = { url: string; title: string };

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

export type WeeklyReport = RunMeta & {
  weekOf: string;
  headline: string;
  sections: { title: string; items: { text: string; label: ReportLabel }[] }[];
  nextTest: { title: string; why: string };
  slack: { sent: boolean; error?: string } | null;
};
