/**
 * Which real integrations are configured. Every screen falls back to sample
 * data when its integration is missing, so the app always runs.
 *
 * Supabase variable names: the current names are *_PUBLISHABLE_KEY and
 * SUPABASE_SECRET_KEY. Older projects (and some Vercel integrations) still use
 * *_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY, so both are accepted.
 */

function value(name: string): string | undefined {
  const raw = process.env[name];
  return raw && raw.trim().length > 0 ? raw.trim() : undefined;
}

export function supabaseConfig(): { url: string; publishableKey: string } | null {
  const url = value("NEXT_PUBLIC_SUPABASE_URL") ?? value("SUPABASE_URL");
  const publishableKey =
    value("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") ??
    value("SUPABASE_PUBLISHABLE_KEY") ??
    value("NEXT_PUBLIC_SUPABASE_ANON_KEY") ??
    value("SUPABASE_ANON_KEY");
  return url && publishableKey ? { url, publishableKey } : null;
}

export function integrationStatus() {
  return {
    supabase: supabaseConfig() !== null,
    anthropic: value("ANTHROPIC_API_KEY") !== undefined,
    firecrawl: value("FIRECRAWL_API_KEY") !== undefined,
    hubspot: value("HUBSPOT_SERVICE_KEY") !== undefined,
    apollo: value("APOLLO_API_KEY") !== undefined,
    instantly: value("INSTANTLY_API_KEY") !== undefined,
    cal: value("CAL_API_KEY") !== undefined,
  };
}

export type IntegrationStatus = ReturnType<typeof integrationStatus>;

export function firecrawlKey(): string | undefined {
  return value("FIRECRAWL_API_KEY");
}

/** Optional comma-separated allowlist. When set, only these emails can create accounts. */
export function allowedEmails(): string[] | null {
  const raw = value("ALLOWED_EMAILS");
  if (!raw) return null;
  return raw
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isEmailAllowed(email: string): boolean {
  const list = allowedEmails();
  return list === null || list.includes(email.trim().toLowerCase());
}
