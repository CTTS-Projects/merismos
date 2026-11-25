/**
 * Connect opens each platform's sign-in in a new tab. When it finishes, that
 * tab lands on /connect/done, which hands the result to the Ads tab that
 * started it over this channel, then closes itself.
 */
export const HANDOFF_CHANNEL = "merismos-connect";

/** done: the sign-in tab's result. ack: the Ads tab took it, so the sign-in tab can close. */
export type HandoffMessage = { type: "done"; id: string; target: string } | { type: "ack"; id: string };

/** Only Ads addresses on this site are followed. */
export function safeAdsTarget(target: string): string | null {
  return /^\/ads(\?[^#]*)?$/.test(target) ? target : null;
}
