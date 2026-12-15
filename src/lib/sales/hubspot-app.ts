import { HubSpotError } from "./hubspot";

/**
 * The Merismos HubSpot app (HUBSPOT_CLIENT_ID / HUBSPOT_CLIENT_SECRET): lets
 * each workspace connect its own HubSpot with a "Connect HubSpot" button.
 * Access tokens last 30 minutes; the refresh token gets a new one.
 */

export const HUBSPOT_SCOPES = ["oauth", "crm.objects.contacts.read", "crm.objects.deals.read", "crm.schemas.deals.read"];
/**
 * Asked for but not required: lets the agent add interested people as contacts.
 * HubSpot refuses a sign-in that asks for a permission the app wasn't set up
 * with, so this is only asked for once HUBSPOT_WRITE_CONTACTS=true, after the
 * app in hubspot/ (which lists it as optional) is uploaded with `hs project upload`.
 */
export const HUBSPOT_OPTIONAL_SCOPES = ["crm.objects.contacts.write"];

export function hubspotWritesContacts(): boolean {
  return process.env.HUBSPOT_WRITE_CONTACTS?.trim().toLowerCase() === "true";
}
const TOKEN_URL = "https://api.hubapi.com/oauth/v3/token";

export type HubSpotTokens = { access: string; refresh: string; expiresAt: string; hubId?: string };

export function hubspotApp(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.HUBSPOT_CLIENT_ID?.trim();
  const clientSecret = process.env.HUBSPOT_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function hubspotLoginUrl(redirectUri: string, state: string): string {
  const app = hubspotApp();
  if (!app) throw new HubSpotError("HubSpot isn't set up: add HUBSPOT_CLIENT_ID and HUBSPOT_CLIENT_SECRET.");
  const url = new URL("https://app.hubspot.com/oauth/authorize");
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", HUBSPOT_SCOPES.join(" "));
  if (hubspotWritesContacts()) url.searchParams.set("optional_scope", HUBSPOT_OPTIONAL_SCOPES.join(" "));
  url.searchParams.set("state", state);
  return url.toString();
}

async function tokenRequest(fields: Record<string, string>): Promise<HubSpotTokens> {
  const app = hubspotApp();
  if (!app) throw new HubSpotError("HubSpot isn't set up: add HUBSPOT_CLIENT_ID and HUBSPOT_CLIENT_SECRET.");
  let response: Response;
  try {
    response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...fields, client_id: app.clientId, client_secret: app.clientSecret }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch {
    throw new HubSpotError("Couldn't reach HubSpot.");
  }
  const data = (await response.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; hub_id?: number; message?: string; status?: string };
  if (!response.ok || !data.access_token) {
    const refreshing = fields.grant_type === "refresh_token";
    if (refreshing && response.status >= 400 && response.status < 500) throw new HubSpotError("Your HubSpot connection has expired. Connect HubSpot again.", true);
    throw new HubSpotError(`HubSpot didn't accept the sign-in${data.message ? `: ${data.message.slice(0, 160)}` : ` (${response.status})`}.`);
  }
  return {
    access: data.access_token,
    // Keep whatever refresh token HubSpot returns; fall back to the old one.
    refresh: data.refresh_token ?? fields.refresh_token ?? "",
    expiresAt: new Date(Date.now() + (Number(data.expires_in) || 1800) * 1000).toISOString(),
    hubId: data.hub_id ? String(data.hub_id) : undefined,
  };
}

export function exchangeHubspotCode(code: string, redirectUri: string): Promise<HubSpotTokens> {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
}

export function refreshHubspotTokens(refresh: string): Promise<HubSpotTokens> {
  return tokenRequest({ grant_type: "refresh_token", refresh_token: refresh });
}
