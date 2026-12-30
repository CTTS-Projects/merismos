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
    /** True when either AI key is set, so screens show real results instead of examples. */
    ai: aiProvider() !== null,
    anthropic: value("ANTHROPIC_API_KEY") !== undefined,
    firecrawl: value("FIRECRAWL_API_KEY") !== undefined,
    hubspot: value("HUBSPOT_SERVICE_KEY") !== undefined || Boolean(value("HUBSPOT_CLIENT_ID") && value("HUBSPOT_CLIENT_SECRET")),
    xai: value("XAI_API_KEY") !== undefined,
    email: value("RESEND_API_KEY") !== undefined && value("EMAIL_FROM") !== undefined,
    /** Voiceovers for video ads. */
    voice: value("ELEVENLABS_API_KEY") !== undefined,
  };
}

/** Ad platforms: an app is "ready" once its client ID and secret are present. */
export function adPlatformStatus() {
  return {
    google: Boolean(value("GOOGLE_ADS_CLIENT_ID") && value("GOOGLE_ADS_CLIENT_SECRET")),
    meta: Boolean(value("META_APP_ID") && value("META_APP_SECRET") && value("META_LOGIN_CONFIG_ID")),
    linkedin: Boolean(value("LINKEDIN_CLIENT_ID") && value("LINKEDIN_CLIENT_SECRET")),
    tiktok: Boolean(value("TIKTOK_APP_ID") && value("TIKTOK_APP_SECRET")),
    x: Boolean(value("X_ADS_CONSUMER_KEY") && value("X_ADS_CONSUMER_SECRET")),
    microsoft: Boolean(value("MICROSOFT_ADS_CLIENT_ID") && value("MICROSOFT_ADS_CLIENT_SECRET") && value("MICROSOFT_ADS_DEVELOPER_TOKEN")),
  };
}

export type AdPlatform = keyof ReturnType<typeof adPlatformStatus>;

/**
 * Which AI does the work: Claude when ANTHROPIC_API_KEY is set, otherwise
 * Grok when XAI_API_KEY is set. With both keys, AI_PROVIDER=grok or
 * AI_PROVIDER=claude picks one. Null means screens show examples.
 */
export function aiProvider(): "claude" | "grok" | null {
  const claude = value("ANTHROPIC_API_KEY") !== undefined;
  const grok = value("XAI_API_KEY") !== undefined;
  const preferred = value("AI_PROVIDER")?.toLowerCase();
  if (grok && (preferred === "grok" || preferred === "xai")) return "grok";
  if (claude) return "claude";
  return grok ? "grok" : null;
}

/** xAI (Grok). XAI_BASE_URL is only for pointing tests at a stand-in server. */
export function xaiConfig(): { key: string; model: string; baseUrl: string } | null {
  const key = value("XAI_API_KEY");
  if (!key) return null;
  return { key, model: value("XAI_MODEL") ?? "grok-4.7", baseUrl: (value("XAI_BASE_URL") ?? "https://api.x.ai/v1").replace(/\/$/, "") };
}

export type IntegrationStatus = ReturnType<typeof integrationStatus>;

export function elevenLabsKey(): string | undefined {
  return value("ELEVENLABS_API_KEY");
}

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

/**
 * Made-up example numbers where a signed-in account has nothing of its own
 * yet: on with SHOW_EXAMPLES=true, off otherwise. The example app with no
 * database always shows them, since it has nothing else to show.
 */
export function showExamples(live: boolean): boolean {
  if (!live) return true;
  return /^(1|true|yes|on)$/i.test(value("SHOW_EXAMPLES") ?? "");
}
