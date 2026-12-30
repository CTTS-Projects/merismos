/** Use only the public hostname so paths, query strings and credentials stay out of lookups. */
export function websiteAvatarHost(domain: string | null | undefined): string | null {
  if (!domain?.trim()) return null;
  const input = domain.trim();
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    const hostname = url.hostname.replace(/\.$/, "");
    if (url.username || url.password || url.port) return null;
    if (hostname.length > 253) return null;
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(hostname)) return null;
    if (/\.(?:local|localhost|internal|intranet|lan|home|corp|test|example|invalid)$/.test(hostname)) return null;
    return hostname;
  } catch {
    return null;
  }
}

export function websiteAvatarUrl(domain: string | null | undefined): string | null {
  const host = websiteAvatarHost(domain);
  if (!host) return null;
  if (host === "merismos.io" || host === "www.merismos.io") return "/icon.svg";
  return `/api/website-avatar?host=${encodeURIComponent(host)}`;
}
