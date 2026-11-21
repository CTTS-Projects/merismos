/** The public address of Merismos: APP_URL when set, otherwise merismos.io. */
export function siteUrl(): string {
  const configured = process.env.APP_URL?.trim().replace(/\/$/, "");
  return configured && /^https?:\/\//.test(configured) ? configured : "https://merismos.io";
}
