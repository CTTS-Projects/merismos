import { safeFetch } from "@/lib/analysis/reader";
import { htmlToText } from "@/lib/analysis/text";
import { colourCounts, logoCandidates, logoDataUrl, pickColours, pickFonts, safeSvg, stylesheetLinks, svgDataUrl, type BrandColours, type BrandFonts } from "./rules.ts";

/**
 * Reads a business's colours, fonts and logo from its own website: the home
 * page, up to three of its stylesheets, and the logo file. Every request goes
 * through safeFetch, which refuses private addresses.
 */

export type WebsiteBrand = {
  colours: BrandColours;
  coloursFound: boolean;
  fonts: BrandFonts;
  logo: string | null;
  logoWhy: string | null;
  sourceUrl: string;
  /** The home page as plain text, for writing the tone of voice. */
  text: string;
};

export class BrandReadError extends Error {}

async function readText(url: URL, accept: string, max: number): Promise<{ text: string; url: string } | null> {
  const response = await safeFetch(url, accept).catch(() => null);
  if (!response || !response.ok) return null;
  if (Number(response.headers.get("content-length") ?? 0) > max) return null;
  return { text: (await response.text()).slice(0, max), url: response.url || url.toString() };
}

async function readLogo(url: string): Promise<string | null> {
  const response = await safeFetch(new URL(url), "image/png,image/jpeg,image/webp,image/svg+xml").catch(() => null);
  if (!response || !response.ok) return null;
  const type = response.headers.get("content-type") ?? "";
  if (Number(response.headers.get("content-length") ?? 0) > 300_000) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  const made = logoDataUrl(type, bytes);
  return "logo" in made ? made.logo : null;
}

export async function readBrandFromWebsite(home: URL): Promise<WebsiteBrand> {
  const page = await readText(home, "text/html,application/xhtml+xml", 3_000_000);
  if (!page) throw new BrandReadError(`Couldn't open ${home.hostname}. Check the address on step 1, or set your brand up by hand below.`);
  const base = new URL(page.url);
  const sheets = await Promise.all(stylesheetLinks(page.text, base).map((href) => readText(new URL(href), "text/css,*/*;q=0.1", 500_000)));
  const css = sheets.map((sheet) => sheet?.text ?? "").join("\n");

  const { colours, found } = pickColours(colourCounts(page.text, css));
  const fonts = pickFonts(page.text, css);

  let logo: string | null = null;
  let logoWhy: string | null = null;
  for (const candidate of logoCandidates(page.text, base).slice(0, 4)) {
    if (candidate.kind === "svg") {
      // Inline SVGs often leave out the namespace, which a standalone file needs.
      const svg = /\sxmlns=/.test(candidate.svg.slice(0, 400)) ? candidate.svg : candidate.svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
      if (svg.length <= 200_000 && safeSvg(svg)) logo = svgDataUrl(svg);
    } else {
      logo = await readLogo(candidate.url);
    }
    if (logo) {
      logoWhy = candidate.why;
      break;
    }
  }
  return { colours, coloursFound: found, fonts, logo, logoWhy, sourceUrl: base.toString(), text: htmlToText(page.text).slice(0, 6000) };
}
