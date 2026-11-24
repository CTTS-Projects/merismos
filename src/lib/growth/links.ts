import type { Citation } from "../research/types.ts";

/** Keeps a link only if the search step actually returned it, so no made-up links reach the screen. Pure. */
export function keepFoundLink(link: string, researchText: string, citations: Citation[]): string | null {
  const clean = link.trim().replace(/[).,;]+$/, "");
  if (!/^https:\/\/\S+$/.test(clean)) return null;
  if (citations.some((citation) => citation.url.replace(/\/$/, "") === clean.replace(/\/$/, ""))) return clean;
  return researchText.includes(clean) ? clean : null;
}
