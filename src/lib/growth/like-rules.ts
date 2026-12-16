import type { ContentFit, ContentResearch, LikeThisResult, LikeThisSource } from "./types.ts";

/**
 * "Make one like this": which posts are worth copying, in what order, and a
 * check that a version borrows the idea, not the words. Pure, so tested.
 */

/** Longest run of the same words, in the same order, found in both texts. */
export function sharedRun(a: string, b: string): number {
  const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").split(/\s+/).filter(Boolean);
  const left = words(a);
  const right = words(b);
  if (!left.length || !right.length) return 0;
  let best = 0;
  let previous = new Array<number>(right.length + 1).fill(0);
  for (let i = 1; i <= left.length; i++) {
    const current = new Array<number>(right.length + 1).fill(0);
    for (let j = 1; j <= right.length; j++) {
      if (left[i - 1] === right[j - 1]) {
        current[j] = previous[j - 1] + 1;
        if (current[j] > best) best = current[j];
      }
    }
    previous = current;
  }
  return best;
}

/** Eight or more words in a row from theirs is copying, not borrowing. */
export const COPY_RUN = 8;
export const tooClose = (theirs: string, ours: string) => sharedRun(theirs, ours) >= COPY_RUN;

const FIT_ORDER: Record<ContentFit, number> = { make: 0, maybe: 1, skip: 2 };

/** Items with their original index (the route asks for one by index), worth-making ones first. */
export function byFit<T extends { fit?: ContentFit }>(items: T[]): { item: T; index: number }[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => FIT_ORDER[a.item.fit ?? "maybe"] - FIT_ORDER[b.item.fit ?? "maybe"] || a.index - b.index);
}

export const likeKey = (source: Pick<LikeThisSource, "kind" | "index">) => `${source.kind}:${source.index}`;

/** The post a "Make one like this" asks about, from the saved Content run. */
export function pickSource(result: Pick<ContentResearch, "trends" | "competitorPosts">, kind: LikeThisSource["kind"], index: number) {
  if (kind === "trend") {
    const item = result.trends[index];
    return item ? { source: { kind, index, title: item.title, platform: item.platform }, platform: item.platform, about: `${item.title}. ${item.what}`, why: item.whyItWorks, borrow: item.borrow ?? "", by: "" } : null;
  }
  const item = result.competitorPosts[index];
  return item ? { source: { kind, index, title: item.angle, platform: item.platform }, platform: item.platform, about: item.what, why: item.whyItWorks, borrow: item.borrow ?? "", by: item.competitor } : null;
}

/** The newest versions made for each post of one Content run. */
export function latestMade(runs: { result: LikeThisResult }[], contentRunId: string | null): Record<string, LikeThisResult> {
  const made: Record<string, LikeThisResult> = {};
  if (!contentRunId) return made;
  for (const { result } of runs) {
    if (result.contentRunId !== contentRunId) continue;
    const key = likeKey(result.source);
    if (!made[key] || made[key].createdAt < result.createdAt) made[key] = result;
  }
  return made;
}
