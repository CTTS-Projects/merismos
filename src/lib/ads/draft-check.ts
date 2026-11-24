import type { AdDraft } from "./types.ts";

function normalise(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** The facts in `used` that aren't in the approved list. Pure. */
export function unapprovedClaims(used: string[], approved: string[]): string[] {
  const allowed = new Set(approved.map(normalise));
  return used.filter((claim) => claim.trim() && !allowed.has(normalise(claim)));
}

/** Flags any fact an ad relies on that isn't in the approved list. Pure. */
export function checkDrafts(ads: Omit<AdDraft, "unapproved">[], approved: string[]): AdDraft[] {
  const allowed = new Set(approved.map(normalise));
  return ads.map((ad) => ({ ...ad, unapproved: ad.claimsUsed.filter((claim) => !allowed.has(normalise(claim))) }));
}
