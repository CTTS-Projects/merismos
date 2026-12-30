const META_SETTINGS = ["META_APP_ID", "META_APP_SECRET", "META_LOGIN_CONFIG_ID"] as const;

export function metaSettings(env: Record<string, string | undefined> = process.env) {
  const [id, secret, configId] = META_SETTINGS.map((name) => env[name]?.trim() ?? "");
  const missing = META_SETTINGS.filter((name) => !env[name]?.trim());
  return { id, secret, configId, missing };
}

export function metaSetupMessage(missing = metaSettings().missing): string {
  return `This deployment is missing ${missing.join(", ")}. On the live site, check the Production environment in Vercel, then redeploy.`;
}

export function metaLoginFailure(reason: string, redirectUri?: string): string | null {
  if (/redirect.?uri|redirect url|url blocked/i.test(reason)) {
    return `Facebook rejected the callback address. Add ${redirectUri ?? "the Merismos callback URL"} under Valid OAuth Redirect URIs in Facebook Login for Business.`;
  }
  if (/config(?:uration)?[ _-]?id|invalid configuration/i.test(reason)) {
    return "Facebook rejected the login configuration. Open Facebook Login for Business → Configurations and check that META_LOGIN_CONFIG_ID belongs to this Meta app.";
  }
  if (/client.secret|app secret|app.?id/i.test(reason)) {
    return "Facebook rejected this app’s credentials. Check that the deployed Meta app ID and secret belong to the same app.";
  }
  return null;
}
