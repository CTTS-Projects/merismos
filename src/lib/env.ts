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
    openai: value("OPENAI_API_KEY") !== undefined,
    perplexity: value("PERPLEXITY_API_KEY") !== undefined,
    slack: value("SLACK_WEBHOOK_URL") !== undefined,
  };
}

/** Ad platforms: an app is "ready" once its client ID and secret are present. */
export function adPlatformStatus() {
  return {
    google: Boolean(value("GOOGLE_ADS_CLIENT_ID") && value("GOOGLE_ADS_CLIENT_SECRET")),
    meta: Boolean(value("META_APP_ID") && value("META_APP_SECRET")),
    linkedin: Boolean(value("LINKEDIN_CLIENT_ID") && value("LINKEDIN_CLIENT_SECRET")),
    tiktok: Boolean(value("TIKTOK_APP_ID") && value("TIKTOK_APP_SECRET")),
    x: Boolean(value("X_ADS_CONSUMER_KEY") && value("X_ADS_CONSUMER_SECRET")),
    microsoft: Boolean(value("MICROSOFT_ADS_CLIENT_ID") && value("MICROSOFT_ADS_DEVELOPER_TOKEN")),
  };
}

export type AdPlatform = keyof ReturnType<typeof adPlatformStatus>;

export function openaiConfig(): { key: string; model: string } | null {
  const key = value("OPENAI_API_KEY");
  return key ? { key, model: value("OPENAI_MODEL") ?? "gpt-5.5" } : null;
}

export function perplexityConfig(): { key: string; model: string } | null {
  const key = value("PERPLEXITY_API_KEY");
  return key ? { key, model: value("PERPLEXITY_MODEL") ?? "sonar" } : null;
}

export function slackWebhookUrl(): string | undefined {
  const url = value("SLACK_WEBHOOK_URL");
  return url && url.startsWith("https://hooks.slack.com/") ? url : undefined;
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
