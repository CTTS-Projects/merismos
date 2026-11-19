import type { Evidence, Experiment, Segment, Tone } from "@/lib/types";

// Single source of truth for how product states map onto the three status tones.

export function experimentTone(status: Experiment["status"]): Tone {
  if (status === "running" || status === "measuring") return "accent";
  if (status === "review") return "strong";
  return "neutral";
}

export function segmentTone(status: Segment["status"]): Tone {
  if (status === "scaling" || status === "testing") return "accent";
  return "neutral";
}

export function evidenceTone(status: Evidence["status"]): Tone {
  if (status === "approved") return "accent";
  if (status === "disputed") return "strong";
  return "neutral";
}
