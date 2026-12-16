import type { Citation, RunMeta } from "../research/types.ts";

/**
 * Publicity: a press release from the owner's news and approved facts, a
 * public media kit page, and journalists to pitch. Pure parts, so tested.
 */

export const NEWS_KINDS = [
  { key: "launch", label: "A launch" },
  { key: "product", label: "A new product or feature" },
  { key: "milestone", label: "A milestone" },
  { key: "partnership", label: "A partnership" },
  { key: "event", label: "An event" },
  { key: "hire", label: "A new hire" },
  { key: "other", label: "Something else" },
] as const;
export type NewsKind = (typeof NEWS_KINDS)[number]["key"];

export const PUBLICITY_LIMITS = { news: 600, city: 60, name: 80, role: 80, bio: 600, oneLiner: 160, about: 1200, facts: 8, links: 5, url: 300, releaseText: 8000 } as const;

export type PressRelease = {
  headline: string;
  subhead: string;
  dateline: string;
  paragraphs: string[];
  quote: { text: string; by: string };
  about: string;
  contact: string;
  claimsUsed: string[];
  unapproved: string[];
};

export type PressReleaseResult = RunMeta & { news: string; kind: NewsKind; release: PressRelease };

export type Journalist = {
  name: string;
  outlet: string;
  kind: "journalist" | "newsletter" | "podcast" | "publication";
  covers: string;
  recentTitle: string;
  recentLink: string | null;
  whyThem: string;
  contactLink: string | null;
  pitch: { subject: string; body: string };
  claimsUsed: string[];
  unapproved: string[];
};

export type MediaListResult = RunMeta & { news: string; journalists: Journalist[]; sources: Citation[] };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "LONDON, 16 December 2026" from a city and a yyyy-mm-dd date; just the date without a city. */
export function datelineFor(city: string, date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const day = match ? `${Number(match[3])} ${MONTHS[Number(match[2]) - 1] ?? ""} ${match[1]}` : date;
  const place = city.trim().toUpperCase();
  return place ? `${place}, ${day}` : day;
}

/** The release as plain text, the way it's emailed or pasted into a newswire. */
export function releaseText(release: PressRelease): string {
  const [first = "", ...rest] = release.paragraphs;
  return [
    "FOR IMMEDIATE RELEASE",
    "",
    release.headline,
    release.subhead,
    "",
    `${release.dateline} — ${first}`,
    ...rest.flatMap((paragraph) => ["", paragraph]),
    ...(release.quote.text ? ["", `“${release.quote.text}” said ${release.quote.by}.`] : []),
    "",
    "About",
    release.about,
    "",
    "Media contact",
    release.contact,
    "",
    "###",
  ]
    .filter((line, index, all) => !(line === "" && all[index - 1] === ""))
    .join("\n")
    .trim();
}

/** Just the story (dateline, paragraphs and quote), for the media kit's "Latest news". */
export function releaseBody(release: PressRelease): string {
  const [first = "", ...rest] = release.paragraphs;
  return [`${release.dateline} — ${first}`, ...rest, ...(release.quote.text ? [`“${release.quote.text}” said ${release.quote.by}.`] : [])].join("\n\n");
}

export function isEmail(value: string): boolean {
  return /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i.test(value.trim()) && value.length <= 254;
}

/** Opens the owner's own email app with the pitch filled in. Mail apps cut long links, so the body is kept under ~1,800 characters. */
export function pitchMailto(to: string, subject: string, body: string): string {
  const cap = 1800;
  const text = body.length > cap ? `${body.slice(0, cap).replace(/\s+\S*$/, "")}…` : body;
  return `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}

/* Media kit ---------------------------------------------------------------- */

export type MediaKitContent = {
  oneLiner: string;
  about: string;
  facts: string[];
  founder: { name: string; role: string; bio: string };
  contact: { name: string; email: string };
  links: { label: string; url: string }[];
  release: { headline: string; text: string } | null;
};

export const EMPTY_MEDIA_KIT: MediaKitContent = { oneLiner: "", about: "", facts: [], founder: { name: "", role: "", bio: "" }, contact: { name: "", email: "" }, links: [], release: null };

const text = (value: unknown, max: number) => String(value ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
const line = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const normalise = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Tidies the editor's media kit. Facts must be approved ones; links must be https; the email must look like one. */
export function cleanMediaKit(input: Partial<Record<keyof MediaKitContent, unknown>>, approvedClaims: string[]): MediaKitContent | { error: string } {
  const allowed = new Map(approvedClaims.map((claim) => [normalise(claim), claim]));
  const facts = (Array.isArray(input.facts) ? input.facts : [])
    .map((fact) => allowed.get(normalise(String(fact))))
    .filter((fact): fact is string => Boolean(fact))
    .slice(0, PUBLICITY_LIMITS.facts);
  const founder = (input.founder ?? {}) as Record<string, unknown>;
  const contact = (input.contact ?? {}) as Record<string, unknown>;
  const email = line(contact.email, 254);
  if (email && !isEmail(email)) return { error: "The contact email doesn't look right." };
  const links: MediaKitContent["links"] = [];
  for (const raw of Array.isArray(input.links) ? input.links : []) {
    const item = raw as Record<string, unknown>;
    const url = line(item?.url, PUBLICITY_LIMITS.url);
    if (!url) continue;
    if (!/^https:\/\/[^\s/]+\.[^\s/]+/i.test(url)) return { error: `Links must start with https:// (check “${url.slice(0, 60)}”).` };
    links.push({ label: line(item?.label, 40) || new URL(url).hostname.replace(/^www\./, ""), url });
  }
  if (links.length > PUBLICITY_LIMITS.links) return { error: `Keep it to ${PUBLICITY_LIMITS.links} links.` };
  const release = input.release as Record<string, unknown> | null | undefined;
  return {
    oneLiner: line(input.oneLiner, PUBLICITY_LIMITS.oneLiner),
    about: text(input.about, PUBLICITY_LIMITS.about),
    facts,
    founder: { name: line(founder.name, PUBLICITY_LIMITS.name), role: line(founder.role, PUBLICITY_LIMITS.role), bio: text(founder.bio, PUBLICITY_LIMITS.bio) },
    contact: { name: line(contact.name, PUBLICITY_LIMITS.name), email },
    links,
    release: release && line(release.headline, 200) ? { headline: line(release.headline, 200), text: text(release.text, PUBLICITY_LIMITS.releaseText) } : null,
  };
}

/** What a published kit must have, in plain words; empty when it's ready. */
export function mediaKitMissing(content: MediaKitContent): string[] {
  const missing: string[] = [];
  if (!content.oneLiner) missing.push("a one-line description");
  if (!content.about) missing.push("the About text");
  if (!content.contact.email) missing.push("a contact email");
  return missing;
}

/** "Acme Studio" → "acme-studio", always 3–60 characters as the database expects. */
export function mediaKitSlug(name: string, suffix = ""): string {
  const base = name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/, "");
  const tail = suffix.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6);
  const slug = [base || "media-kit", tail].filter(Boolean).join("-");
  return slug.length >= 3 ? slug : `${slug}-kit`;
}
