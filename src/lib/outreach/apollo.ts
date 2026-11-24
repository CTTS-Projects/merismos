import { MAX_LOOKUP } from "./checks.ts";
import type { FoundPerson, PeopleFilters, Prospect } from "./types.ts";

/**
 * Apollo: finds people by job, seniority, place and company size, then looks
 * up their work email. Searching is free; each email found costs one Apollo
 * credit on the customer's own Apollo plan. Only verified emails are kept.
 * No imports from "@/", so tests can load it.
 */

const BASE = (process.env.APOLLO_BASE_URL ?? "https://api.apollo.io").replace(/\/$/, "");

export const PAGE_SIZE = 25;
export { MAX_LOOKUP };

export class ApolloError extends Error {
  expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

export function describeApolloError(status: number, message: string): ApolloError {
  if (status === 401) return new ApolloError("Apollo didn't accept the API key. Create a new key in Apollo (Settings → Integrations → API Keys) and connect again.", true);
  if (status === 403) return new ApolloError("This Apollo key can't do that. Create a key with \"People API Search\" and \"Bulk People Enrichment\" turned on (or a master key), then connect again.", true);
  if (status === 422) return new ApolloError("Apollo didn't accept those filters. Try fewer or simpler ones.");
  if (status === 429) return new ApolloError("You've hit Apollo's limit for now. Wait a minute and try again.");
  return new ApolloError(`Apollo said: ${message.slice(0, 200) || `error ${status}`}`);
}

async function call<T>(key: string, path: string, query: URLSearchParams, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/api/v1/${path}?${query}`, {
      method: "POST",
      headers: { "x-api-key": key, "Content-Type": "application/json", "Cache-Control": "no-cache" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApolloError("Couldn't reach Apollo. Check your connection and try again.");
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const record = (data ?? {}) as { error?: string; message?: string };
    throw describeApolloError(response.status, record.error ?? record.message ?? text);
  }
  return data as T;
}

/** The search as Apollo's query string. Asks only for people with a verified email. Pure. */
export function searchQuery(filters: PeopleFilters, page: number, perPage = PAGE_SIZE): URLSearchParams {
  const query = new URLSearchParams({ page: String(Math.max(1, Math.min(page, 500))), per_page: String(perPage) });
  for (const title of filters.titles) query.append("person_titles[]", title);
  if (filters.titles.length) query.set("include_similar_titles", "true");
  for (const seniority of filters.seniorities) query.append("person_seniorities[]", seniority);
  for (const location of filters.locations) query.append("person_locations[]", location);
  for (const size of filters.sizes) query.append("organization_num_employees_ranges[]", size);
  if (filters.keywords.trim()) query.set("q_keywords", filters.keywords.trim());
  query.append("contact_email_status[]", "verified");
  return query;
}

type SearchRow = { id: string; first_name?: string | null; last_name?: string | null; last_name_obfuscated?: string | null; title?: string | null; has_email?: boolean; organization?: { name?: string | null } | null };

export function toFound(rows: SearchRow[]): FoundPerson[] {
  return rows
    .filter((row) => row.id)
    .map((row) => ({
      id: row.id,
      firstName: row.first_name ?? "",
      lastName: row.last_name ?? row.last_name_obfuscated ?? "",
      title: row.title ?? "",
      company: row.organization?.name ?? "",
      hasEmail: row.has_email !== false,
    }));
}

/** One page of matching people. Free: Apollo charges nothing for searching. */
export async function searchPeople(key: string, filters: PeopleFilters, page: number): Promise<{ people: FoundPerson[]; total: number }> {
  const data = await call<{ people?: SearchRow[]; total_entries?: number }>(key, "mixed_people/api_search", searchQuery(filters, page));
  return { people: toFound(data.people ?? []), total: data.total_entries ?? 0 };
}

/** Proves a key works and can search, without using any credits. */
export async function checkApolloKey(key: string): Promise<void> {
  await call(key, "mixed_people/api_search", new URLSearchParams({ page: "1", per_page: "1" }));
}

type MatchRow = {
  id?: string;
  first_name?: string | null;
  last_name?: string | null;
  title?: string | null;
  email?: string | null;
  email_status?: string | null;
  organization?: { name?: string | null; primary_domain?: string | null; website_url?: string | null } | null;
} | null;

/** Matches with a verified work email, as people to email. Pure. */
export function toProspects(rows: MatchRow[]): Prospect[] {
  return rows.flatMap((row) => {
    if (!row?.email || row.email_status !== "verified") return [];
    return [{
      email: row.email.toLowerCase(),
      firstName: row.first_name ?? "",
      lastName: row.last_name ?? "",
      company: row.organization?.name ?? "",
      website: (row.organization?.primary_domain ?? row.organization?.website_url ?? "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, ""),
      title: row.title ?? "",
      source: "apollo" as const,
    }];
  });
}

/** Looks up work emails, 10 people per call. Costs about one Apollo credit per email found. */
export async function lookUpEmails(key: string, ids: string[]): Promise<{ people: Prospect[]; asked: number; credits: number }> {
  const unique = [...new Set(ids)].slice(0, MAX_LOOKUP);
  const people: Prospect[] = [];
  let credits = 0;
  for (let start = 0; start < unique.length; start += 10) {
    const details = unique.slice(start, start + 10).map((id) => ({ id }));
    const data = await call<{ matches?: MatchRow[]; credits_consumed?: number }>(key, "people/bulk_match", new URLSearchParams({ reveal_personal_emails: "false", reveal_phone_number: "false" }), { details });
    people.push(...toProspects(data.matches ?? []));
    credits += data.credits_consumed ?? 0;
  }
  return { people, asked: unique.length, credits };
}
