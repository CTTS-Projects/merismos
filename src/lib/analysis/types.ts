// Shared between the analysis API and the onboarding screen (no server-only imports).

import type { BusinessAnswers } from "./answers.ts";

export type ClaimCategory = "offer" | "proof" | "customer" | "differentiator" | "pricing" | "company";

export type AnalysisClaim = {
  statement: string;
  category: ClaimCategory;
  quote: string;
  sourceUrl: string | null;
  /** True when the quote was found word-for-word on the cited page. */
  verified: boolean;
  confidence: number;
};

export type AnalysisSegment = {
  name: string;
  fit: number;
  reason: string;
  whyItFits: string[];
  risks: string[];
  angle: string;
  /** Only the development adapter has sizes; real sizing arrives with a data provider. */
  companies?: string;
};

export type AnalysisResult = {
  mode: "live" | "development";
  /** "answers": no website, built from the owner's answers to a few questions. */
  source?: "website" | "answers";
  /** Kept so the questions can be shown again, filled in, for editing. */
  answers?: BusinessAnswers;
  /** Empty when the business has no website. */
  domain: string;
  companyName: string;
  summary: string;
  positioning: string;
  primaryBuyer: string;
  problem: string;
  outcome: string;
  salesMotion: string;
  facts: { label: string; value: string; confidence: number; basis: "evidence" | "inference" }[];
  claims: AnalysisClaim[];
  neverClaim: string[];
  segments: AnalysisSegment[];
  message: { subject: string; body: string; supported: number; inferred: number };
  pages: { url: string; title: string }[];
  reader?: "firecrawl" | "basic";
  readerNote?: string;
  usage?: { model: string; inputTokens: number; outputTokens: number; costUsd: number };
  saved: { workspaceId: string; analysisId: string; twinId: string } | null;
  saveNote?: string;
};

export type AnalyzeStage = "reading" | "analysing" | "checking" | "saving";

export type AnalyzeEvent =
  | { type: "progress"; stage: AnalyzeStage; message: string }
  | { type: "result"; analysis: AnalysisResult }
  | { type: "error"; message: string };
