/**
 * The address a platform sends people back to after they sign in. It has to
 * match, character for character, an address registered in that platform's
 * developer console. Pure, so it's tested. No imports, so tests can load it.
 */

export type CallbackInput = {
  /** APP_URL, when set. */
  appUrl?: string;
  /** VERCEL_ENV: "production", "preview" or "development". */
  vercelEnv?: string;
  /** VERCEL_PROJECT_PRODUCTION_URL: the project's shortest custom domain, e.g. "merismos.io". */
  productionHost?: string;
  /** The address the browser used, e.g. "https://www.merismos.io". */
  origin: string;
};

/**
 * Order: APP_URL; then, on the live site, the main domain (so merismos.io is
 * used even when someone opened www.merismos.io); then the address in use.
 * Locally, 127.0.0.1 becomes localhost because platforms only accept plain
 * http for localhost; the callback hops back to 127.0.0.1.
 */
export function callbackBase(input: CallbackInput): string {
  const configured = input.appUrl?.trim().replace(/\/+$/, "");
  if (configured && /^https?:\/\//.test(configured)) return configured;
  const host = input.productionHost?.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (input.vercelEnv === "production" && host) return `https://${host}`;
  const origin = new URL(input.origin);
  if (origin.hostname === "127.0.0.1") return `http://localhost${origin.port ? `:${origin.port}` : ""}`;
  return origin.origin;
}

export function callbackUrl(input: CallbackInput, platform: string): string {
  return `${callbackBase(input)}/api/connect/${platform}/callback`;
}
