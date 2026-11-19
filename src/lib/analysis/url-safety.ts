import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Turns user input like "acme.com" into a safe https URL, or null.
 * Only public web addresses are allowed: no credentials, odd ports,
 * IP literals or internal hostnames.
 */
export function normalizeWebsiteUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (trimmed.length < 3 || trimmed.length > 2048) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "80" && url.port !== "443") return null;

  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host.endsWith(".")) return null;
  if (isIP(host.replace(/^\[|\]$/g, "")) !== 0) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/.test(host)) return null;

  url.hash = "";
  return url;
}

/** True only for addresses on the public internet. */
export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isPublicIPv4(address);
  if (version === 6) return isPublicIPv6(address);
  return false;
}

function isPublicIPv4(address: string): boolean {
  const [a, b] = address.split(".").map(Number);
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a >= 224) return false; // multicast and reserved
  return true;
}

function isPublicIPv6(address: string): boolean {
  const ip = address.toLowerCase();
  if (ip === "::" || ip === "::1") return false;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPublicIPv4(mapped[1]);
  if (/^f[cd]/.test(ip)) return false; // unique local
  if (/^fe[89ab]/.test(ip)) return false; // link-local
  if (ip.startsWith("ff")) return false; // multicast
  if (ip.startsWith("2001:db8")) return false; // documentation
  if (ip.startsWith("64:ff9b:")) return false; // NAT64
  return true;
}

/** Resolves a hostname and refuses it if any address is not public. */
export async function assertPublicHost(hostname: string): Promise<void> {
  const results = await lookup(hostname, { all: true });
  if (results.length === 0 || results.some((result) => !isPublicAddress(result.address))) {
    throw new Error("That address isn't a public website.");
  }
}

/** www.acme.com and acme.com count as the same site. */
export function sameSite(a: string, b: string): boolean {
  const strip = (host: string) => host.toLowerCase().replace(/^www\./, "");
  return strip(a) === strip(b);
}
