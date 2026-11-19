/**
 * Status is expressed with three tones only, so no off-palette colour can
 * creep back in: accent (active / positive), neutral (waiting / informational)
 * and strong (needs a person / blocked).
 */
export type Tone = "accent" | "neutral" | "strong";

export type Status = {
  label: string;
  tone: Tone;
};

export type Segment = {
  id: string;
  name: string;
  fit: number;
  companies: number;
  contacts: number;
  cpl: number | null;
  status: "scaling" | "testing" | "discovery" | "paused";
  evidence: string[];
  risks: string[];
  angle: string;
};

export type Experiment = {
  id: string;
  name: string;
  hypothesis: string;
  channel: string;
  segment: string;
  status: "draft" | "review" | "running" | "measuring" | "complete";
  progress: number;
  primaryMetric: string;
  result: string;
  decisionDate: string;
};

export type Evidence = {
  id: string;
  statement: string;
  source: string;
  freshness: string;
  status: "approved" | "inferred" | "expired" | "disputed";
};

export type Conversation = {
  id: string;
  person: string;
  company: string;
  role: string;
  preview: string;
  classification: "interested" | "question" | "referral" | "not-now";
  receivedAt: string;
  confidence: number;
  needsHuman: boolean;
};
