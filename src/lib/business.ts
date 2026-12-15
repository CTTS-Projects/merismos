/**
 * Several businesses in one account. The database already walls each business
 * off and lets a person belong to several; this only decides which one they're
 * working in. The choice lives in a cookie, but it can only pick among the
 * person's own businesses: the database still decides what they can read.
 */

export const BUSINESS_COOKIE = "merismos_business";

/** Each business runs its own AI work on the platform's account, so keep it sensible. */
export const MAX_BUSINESSES = 10;

export type BusinessRole = "owner" | "editor" | "viewer";
export type BusinessRef = { id: string; name: string; domain: string | null; role: BusinessRole };

/** The business picked last, if it's still theirs; otherwise their first. */
export function chooseBusiness<T extends { id: string }>(businesses: T[], picked: string | null | undefined): T | null {
  if (picked) {
    const found = businesses.find((business) => business.id === picked);
    if (found) return found;
  }
  return businesses[0] ?? null;
}

/** Why a new business name can't be used, or null if it's fine. */
export function businessNameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) return "Type the business's name.";
  if (trimmed.length > 80) return "Keep the name under 80 characters.";
  return null;
}

/** Two letters for the square beside the name. */
export function initials(text: string): string {
  const words = text.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((words[0]?.[0] ?? "M") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
}
