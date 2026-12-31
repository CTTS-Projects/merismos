import sharp from "sharp";
import { safeFetch } from "../analysis/reader.ts";
import { htmlToText } from "../analysis/text.ts";
import { DEFAULT_COLOURS, logoDataUrl, safeSvg, svgDataUrl, type BrandColours, type BrandEvidence, type BrandFonts } from "./rules.ts";
import { belongsToBrand, brandDocument, brandPageCandidates, brandSectionCandidates, brandUrl, guideColours, guideFonts, isBrandGuide, pageLogos, siteStyles, stylesheetLinks, type BrandDocument } from "./sources.ts";

export type WebsiteBrand = {
  colours: BrandColours;
  coloursFound: boolean;
  fonts: BrandFonts;
  logo: string | null;
  logoWhy: string | null;
  sourceUrl: string;
  evidence: BrandEvidence;
  /** Homepage and public brand guidance, for drafting tone of voice. */
  text: string;
};

export class BrandReadError extends Error {}

async function boundedBytes(response: Response, max: number): Promise<Buffer | null> {
  if (!response.body) return null;
  if (!response.ok || Number(response.headers.get("content-length") ?? 0) > max) {
    await response.body.cancel();
    return null;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.length;
      if (size > max) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

type Reader = typeof safeFetch;

function brandFetcher(read: Reader, signal: AbortSignal) {
  return async (url: URL, accept: string, max: number, home?: URL) => {
    try {
      const response = await read(url, accept, {
        signal,
        allowUrl: (target) => Boolean(brandUrl(target.href, url)) && (!home || belongsToBrand(target, home)),
      });
      if (!response) return null;
      const bytes = await boundedBytes(response, max);
      return bytes && { bytes, url: new URL(response.url || url.href), type: response.headers.get("content-type") ?? "" };
    } catch {
      return null;
    }
  };
}

type FetchBrand = ReturnType<typeof brandFetcher>;

async function readPage(fetchAsset: FetchBrand, url: URL, home?: URL) {
  const file = await fetchAsset(url, "text/html,application/xhtml+xml", 2_500_000, home);
  return file && /html/i.test(file.type) ? brandDocument(file.bytes.toString("utf8"), file.url) : null;
}

async function readLogo(fetchAsset: FetchBrand, url: string): Promise<string | null> {
  const file = await fetchAsset(new URL(url), "image/png,image/jpeg,image/webp,image/svg+xml", 300_000);
  if (!file) return null;
  if (/image\/svg\+xml/i.test(file.type) || /^\s*(?:<\?xml[\s\S]*?\?>\s*)?<svg\b/i.test(file.bytes.toString("utf8", 0, 512))) {
    const made = logoDataUrl("image/svg+xml", file.bytes);
    return "logo" in made ? made.logo : null;
  }
  try {
    const image = sharp(file.bytes, { limitInputPixels: 4096 * 4096 });
    const { format, width, height } = await image.metadata();
    if (!width || !height || Math.min(width, height) < 16 || !["png", "jpeg", "webp"].includes(format ?? "")) return null;
    const rendered = await image.resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true }).webp({ quality: 96 }).toBuffer();
    const made = logoDataUrl("image/webp", rendered);
    return "logo" in made ? made.logo : null;
  } catch {
    return null;
  }
}

async function firstLogo(fetchAsset: FetchBrand, pages: { page: BrandDocument; official: boolean }[]) {
  const seen = new Set<string>();
  const candidates = pages.flatMap(({ page, official }) => pageLogos(page, official).slice(0, 6).map((candidate) => ({ candidate, url: page.url.href })));
  const unique = candidates.filter(({ candidate }) => {
    const id = candidate.kind === "url" ? candidate.url : candidate.svg;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  }).slice(0, 14);
  const logos = await Promise.all(unique.map(async ({ candidate, url }) => {
    let logo: string | null;
    if (candidate.kind === "svg") {
      const svg = /\sxmlns=/.test(candidate.svg.slice(0, 400)) ? candidate.svg : candidate.svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
      logo = safeSvg(svg) ? svgDataUrl(svg) : null;
    } else {
      logo = await readLogo(fetchAsset, candidate.url);
    }
    return { logo, why: candidate.why, url };
  }));
  return logos.find((entry) => entry.logo);
}

/** Prefer official guidelines and fill only evidenced gaps from the homepage. */
export async function readBrandFromWebsite(home: URL, guide?: URL, read: Reader = safeFetch): Promise<WebsiteBrand> {
  const fetchAsset = brandFetcher(read, AbortSignal.timeout(24_000));
  const [page, specifiedGuide] = await Promise.all([
    readPage(fetchAsset, home),
    guide && belongsToBrand(guide, home) ? readPage(fetchAsset, guide, home) : null,
  ]);
  if (guide && !specifiedGuide) throw new BrandReadError("Couldn’t open that brand page. Use a public page on your project’s website or a brand subdomain.");
  if (!page && !specifiedGuide) throw new BrandReadError("Couldn’t open the project website. Check the website address in Business profile.");
  const sheets = Promise.all((page ? stylesheetLinks(page.html, page.url, 5) : []).map((href) =>
    fetchAsset(new URL(href), "text/css,*/*;q=0.1", 850_000),
  ));

  let official = specifiedGuide;
  if (official && official.url.href === page?.url.href && !isBrandGuide(official)) {
    throw new BrandReadError("That address leads back to your homepage. Paste the exact brand page URL.");
  }
  if (!official && page) {
    if (isBrandGuide(page)) official = page;
    else {
      const candidates = await Promise.all(brandPageCandidates(page).map((url) => readPage(fetchAsset, url, page.url)));
      official = candidates.find((entry) => entry && entry.url.href !== page.url.href && isBrandGuide(entry)) ?? null;
    }
  }
  const guidelines = official ? [official] : [];
  if (official) {
    const canonical = page?.url ?? home;
    const seen = new Set([official.url.href, ...(page ? [page.url.href] : [])]);
    for (let depth = 0, frontier = [official]; depth < 2 && frontier.length; depth++) {
      const candidates = [...new Map(frontier.flatMap((entry) => brandSectionCandidates(entry, canonical)).map((url) => [url.href, url])).values()];
      const next = candidates.filter((url) => !seen.has(url.href)).slice(0, 5);
      for (const url of next) seen.add(url.href);
      const subpages = await Promise.all(next.map((url) => readPage(fetchAsset, url, canonical)));
      frontier = subpages.filter((entry): entry is BrandDocument => {
        if (!entry || guidelines.some((guidePage) => guidePage.url.href === entry.url.href) || entry.url.href === page?.url.href) return false;
        guidelines.push(entry);
        seen.add(entry.url.href);
        return true;
      });
    }
  }

  const [files, logo] = await Promise.all([
    sheets,
    firstLogo(fetchAsset, [...guidelines.map((entry) => ({ page: entry, official: true })), ...(page ? [{ page, official: false }] : [])]),
  ]);
  const colours: BrandColours = { ...DEFAULT_COLOURS };
  const fonts: BrandFonts = { heading: "", body: "" };
  const evidence: BrandEvidence = { colours: {}, fonts: {}, logo: logo?.url ?? null };
  const sources = guidelines.map((entry) => ({ url: entry.url.href, colours: guideColours(entry), fonts: guideFonts(entry) }));
  if (page && page.url.href !== official?.url.href) {
    const style = siteStyles(page, files.map((file) => file?.bytes.toString("utf8") ?? "").join("\n"), guidelines.length > 0);
    sources.push({ ...style, url: page.url.href });
  }
  for (const entry of sources) {
    for (const key of Object.keys(colours) as (keyof BrandColours)[]) {
      const value = entry.colours[key];
      if (!evidence.colours[key] && value) {
        colours[key] = value;
        evidence.colours[key] = entry.url;
      }
    }
    for (const key of Object.keys(fonts) as (keyof BrandFonts)[]) {
      const value = entry.fonts[key];
      if (!evidence.fonts[key] && value) {
        fonts[key] = value;
        evidence.fonts[key] = entry.url;
      }
    }
  }
  const guidance = guidelines.map((entry) => htmlToText(entry.html).slice(0, 2500)).join("\n").slice(0, 4500);
  return {
    colours, fonts,
    coloursFound: Boolean(evidence.colours.primary),
    logo: logo?.logo ?? null,
    logoWhy: logo?.why ?? null,
    sourceUrl: official?.url.href ?? page!.url.href,
    evidence,
    text: [guidance, page && page !== official ? htmlToText(page.html).slice(0, 5000) : ""].filter(Boolean).join("\n\n").slice(0, 8500),
  };
}
