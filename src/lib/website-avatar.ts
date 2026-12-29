/** Use only the public hostname so paths, query strings and credentials stay out of lookups. */
export function websiteAvatarUrl(domain: string | null | undefined): string | null {
  if (!domain?.trim()) return null;
  const input = domain.trim();
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    const hostname = url.hostname.replace(/\.$/, "");
    if (url.username || url.password || url.port) return null;
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(hostname)) return null;
    if (/\.(?:local|localhost|internal|intranet|lan|home|corp|test|example|invalid)$/.test(hostname)) return null;
    if (hostname === "merismos.io" || hostname === "www.merismos.io") return "/icon.svg";
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
  } catch {
    return null;
  }
}
