import { parse, serializeOuter, type DefaultTreeAdapterTypes as Html } from "parse5";
import postcss from "postcss";
import { getDomain } from "tldts";
import { htmlToText } from "../analysis/text.ts";
import { normalizeWebsiteUrl, sameSite } from "../analysis/url-safety.ts";
import { colourCounts, hsl, logoCandidates, normaliseHex, pickFonts, stylesheetLinks, type BrandColours, type BrandFonts, type LogoCandidate } from "./rules.ts";


const BRAND_PATH = /(?:^|\/)(?:brand(?:s|ing)?(?:[-_](?:guidelines|identity|assets|kit|toolkit|resources|center|centre|design|logo|foundations))?|logos|(?:press|media)[-_]kit)(?:\/|$)/i;
const BRAND_LABEL = /\b(?:brand (?:guidelines?|assets|identity|kit|toolkit|resources)|(?:press|media) kit|branding guidelines?)\b/i;
const sections = /\b(?:palettes?|colors?|colours?|typography|typefaces?|fonts?|logos?|wordmarks?)\b/i;
const colourSection = /\b(?:palettes?|colou?rs?|swatches)\b/i;
const fontSection = /\b(?:typography|fonts?|typefaces?)\b/i;
const HEX = /#[\da-f]{6}\b|#[\da-f]{3}\b/gi;

export function brandUrl(value: string, base: URL): URL | null {
  if (!value.trim()) return null;
  const url = URL.parse(value.trim(), base);
  return url && (url.protocol === "https:" || url.protocol === "http:") ? normalizeWebsiteUrl(url.href) : null;
}

export function belongsToBrand(url: URL, home: URL): boolean {
  if (sameSite(url.hostname, home.hostname)) return true;
  const root = getDomain(home.hostname, { allowPrivateDomains: true });
  return Boolean(root && root === getDomain(url.hostname, { allowPrivateDomains: true }));
}

const attr = (node: Html.Element, name: string) => node.attrs.find((item) => item.name === name)?.value ?? "";
const clean = (value: string) => value.replace(/\s+/g, " ").trim();

function* elements(root: Html.ParentNode): Generator<Html.Element> {
  const pending = [...root.childNodes].reverse();
  while (pending.length) {
    const node = pending.pop()!;
    if (!("tagName" in node)) continue;
    yield node;
    if (!["script", "style", "template", "svg", "noscript"].includes(node.tagName)) {
      for (let index = node.childNodes.length - 1; index >= 0; index--) pending.push(node.childNodes[index]);
    }
  }
}

function elementText(node: Html.Element): string {
  return clean(htmlToText(serializeOuter(node)));
}

const isHeading = (node: Html.Element) => /^h[1-6]$/.test(node.tagName);

export function brandDocument(html: string, url: URL) {
  const nodes = [...elements(parse(html))];
  const links = nodes.filter((node) => node.tagName === "a" && attr(node, "href")).map((node) => ({
    url: brandUrl(attr(node, "href"), url),
    label: elementText(node),
  })).filter((link): link is { url: URL; label: string } => Boolean(link.url));
  return { html, url, nodes, links };
}

export type BrandDocument = ReturnType<typeof brandDocument>;

export function brandPageCandidates(page: BrandDocument): URL[] {
  const linked = page.links.filter(({ url, label }) =>
    belongsToBrand(url, page.url) && (BRAND_PATH.test(url.pathname) || BRAND_LABEL.test(label) || /^(brand|branding)\./i.test(url.hostname))
    && !/\.[a-z0-9]{2,5}$/i.test(url.pathname),
  ).sort((a, b) => Number(BRAND_LABEL.test(b.label)) - Number(BRAND_LABEL.test(a.label))).map(({ url }) => url);
  const common = ["/brand", "/brand-guidelines", "/brand-assets", "/branding", "/press-kit", "/brands", "/logos"].map((path) => new URL(path, page.url));
  const root = getDomain(page.url.hostname, { allowPrivateDomains: true });
  const subdomain = root ? [new URL(`https://brand.${root}/`)] : [];
  return uniqueBrandPages([...linked, ...subdomain, ...common], page.url).slice(0, 10);
}

export function brandSectionCandidates(page: BrandDocument, home: URL): URL[] {
  const linked = page.links.filter(({ url, label }) =>
    belongsToBrand(url, home) && (BRAND_LABEL.test(label) || sections.test(label) || sections.test(url.pathname)) &&
    !/(?:^|\/)(?:product[-_/]|data-visualization(?:\/|$))/i.test(url.pathname) &&
    (!sameSite(url.hostname, home.hostname) || BRAND_PATH.test(url.pathname) || /^(brand|branding|design)\./i.test(url.hostname)) &&
    !/\.[a-z0-9]{2,5}$/i.test(url.pathname),
  ).sort((a, b) => sectionScore(b.label) - sectionScore(a.label));
  return uniqueBrandPages(linked.map(({ url }) => url), page.url).slice(0, 5);
}

function sectionScore(label: string) {
  return (BRAND_LABEL.test(label) ? 3 : 0) + (/^\s*(?:colors?|colours?|typography|typefaces?|fonts?|logos?|palette)\s*$/i.test(label) ? 2 : 0);
}

function uniqueBrandPages(urls: URL[], current: URL) {
  const key = (url: URL) => url.origin + url.pathname.replace(/\/+$/, "");
  const seen = new Set([key(current)]);
  return urls.filter((url) => {
    if (seen.has(key(url))) return false;
    seen.add(key(url));
    url.hash = "";
    return true;
  });
}

export function isBrandGuide(page: BrandDocument): boolean {
  const headings = page.nodes.filter((node) => node.tagName === "title" || isHeading(node)).map(elementText);
  return headings.some((label) => BRAND_LABEL.test(label) || /\b(?:brand guidelines?|brand toolkit|brand standards|visual identity|logo usage|design guidelines|brandbook|brand book)\b/i.test(label))
    || (headings.some((label) => sections.test(label)) && (BRAND_PATH.test(page.url.pathname) || /^brand\./i.test(page.url.hostname)));
}

function inContent(node: Html.Element, includeHeader = true): boolean {
  for (let parent = node.parentNode; parent && "tagName" in parent; parent = parent.parentNode) {
    if (["nav", "footer", "aside", "head"].includes(parent.tagName) || (!includeHeader && parent.tagName === "header") || parent.attrs.some(({ name }) => name === "hidden") || attr(parent, "aria-hidden") === "true") return false;
  }
  return true;
}

const colourSlot = (label: string): keyof BrandColours | undefined => {
  if (/\b(accent|secondary|supporting)\b/i.test(label)) return "accent";
  if (/\b(primary|main|signature)\b/i.test(label)) return "primary";
  if (/\b(dark|black|ink|charcoal|foreground)\b/i.test(label)) return "dark";
  if (/\b(light|white|ivory|cream|background)\b/i.test(label)) return "light";
};

export function guideColours(page: BrandDocument): Partial<BrandColours> {
  const palette: Partial<BrandColours> = {};
  const swatches = new Set<string>();
  const primarySwatches = new Set<string>();
  let section = "";
  for (const node of page.nodes) {
    if (!inContent(node)) continue;
    if (isHeading(node)) section = elementText(node);
    if (!/^(?:h[1-6]|p|li|tr|dd|dt|div|span|code|td|th|figcaption)$/.test(node.tagName)) continue;
    if (node.childNodes.some((child) => "tagName" in child && /^(?:div|li|p|tr|ul|table|section|h[1-6])$/.test(child.tagName)) && node.tagName !== "tr") continue;
    const label = elementText(node);
    if (label.length > 250 || !label.includes("#")) continue;
    const hexes = [...new Set([...label.matchAll(HEX)].map((value) => normaliseHex(value[0])!))];
    if (!hexes.length || /\b(?:do not|incorrect|example|avoid)\b/i.test(section) || (!colourSlot(label) && !colourSection.test(section))) continue;
    if (hexes.length === 1) {
      const slot = colourSlot(label);
      if (slot) palette[slot] ??= hexes[0];
    }
    for (const hex of hexes) {
      swatches.add(hex);
      if (colourSlot(section) === "primary") primarySwatches.add(hex);
    }
  }
  const inferred = detectedColours(new Map([...swatches].map((hex) => [hex, 1])), true);
  const primaryOptions = primarySwatches.size ? primarySwatches : swatches;
  const branded = [...primaryOptions].filter((hex) => hex !== palette.light && hex !== palette.dark && hex !== palette.accent);
  const first = primaryOptions.values().next().value;
  const primary = palette.primary ?? (branded.length === 1 ? branded[0] : first === inferred.primary ? first : undefined);
  return {
    ...(primary && primary !== palette.accent ? { primary } : {}),
    ...(inferred.dark ? { dark: inferred.dark } : {}),
    ...(inferred.light ? { light: inferred.light } : {}),
    ...palette,
  };
}

export function detectedColours(counts: Map<string, number>, official = false): Partial<BrandColours> {
  const values = [...counts].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
  const dark = values.find((hex) => hsl(hex).l < 0.2);
  const light = values.find((hex) => hsl(hex).l >= 0.9);
  const colourful = values.filter((hex) => {
    const { s, l } = hsl(hex);
    return s >= 0.25 && l >= 0.15 && l <= 0.88;
  });
  const primary = colourful[0] ?? (official ? dark : undefined);
  const accent = primary ? colourful.find((hex) => hex !== primary && hueOrLightnessDiff(hex, primary)) : undefined;
  return { ...(primary ? { primary } : {}), ...(accent ? { accent } : {}), ...(dark ? { dark } : {}), ...(light ? { light } : {}) };
}

function hueOrLightnessDiff(a: string, b: string): boolean {
  const first = hsl(a);
  const second = hsl(b);
  const gap = Math.abs(first.h - second.h);
  return Math.min(gap, 360 - gap) >= 30 || Math.abs(first.l - second.l) >= 0.25;
}

const FONT_VALUE = /^[\p{L}\p{N}][\p{L}\p{N} .'-]{1,39}$/u;
const isFontName = (name: string) => FONT_VALUE.test(name) && !/\b(?:they|are|should|our|for|use|usage|weights?|uppercase|headings?|body text|typography|fonts?|typefaces?|primary|secondary|palettes?|colou?rs?|regular|bold|italic|mono companion)\b/i.test(name);

export function guideFonts(page: BrandDocument): Partial<BrandFonts> {
  const fonts: Partial<BrandFonts> = {};
  let activeSlot: keyof BrandFonts | undefined;
  let activeLevel = 0;
  let typography = false;
  let preferred = "";
  const slot = (text: string): keyof BrandFonts | undefined => {
    if (/\b(?:body|text|paragraphs?)\b/i.test(text)) return "body";
    if (/\b(?:headings?|headlines?|display)\b/i.test(text)) return "heading";
  };
  for (const node of page.nodes) {
    if (!inContent(node) || !/^(?:h[1-6]|p|li|dt|dd|tr)$/.test(node.tagName)) continue;
    const text = elementText(node);
    const level = isHeading(node) ? Number(node.tagName[1]) : 0;
    if (level && (level <= 2 || fontSection.test(text) || colourSection.test(text))) {
      if (fontSection.test(text)) typography = true;
      else if (colourSection.test(text) || /\b(?:logos?|wordmarks?)\b/i.test(text)) typography = false;
    }
    const label = /^(headings?|headlines?|display|body|text|paragraphs?|primary|secondary)(?:[ -](?:text|font|typeface|typography))?(?:\s*[:–—|]\s*|\s+-\s+|\s+)(.+)$/i.exec(text);
    const value = label?.[2].trim().replace(/^["“']|["”']$/g, "");
    if (label && value && isFontName(value) && (typography || fontSection.test(text) || /[:–—|]/.test(text) && !/^(?:primary|secondary)$/i.test(label[1]))) {
      const key = slot(label[1]);
      if (key) fonts[key] ??= value;
      if (/^primary$/i.test(label[1]) && typography) preferred ||= value;
      continue;
    }
    const role = /^(?:headings?|headlines?|display|body|body text|text|paragraphs?|primary|secondary)(?:\s+(?:font|typeface))?$/i.test(text) ? slot(text) : undefined;
    if (level && role) {
      activeSlot = role;
      activeLevel = level;
      continue;
    }
    if (level && level <= activeLevel) activeSlot = undefined;
    if (activeSlot && isFontName(text)) {
      fonts[activeSlot] ??= text;
      activeSlot = undefined;
    }
    if (typography) {
      const recommendedAfter = /(?:typographic approach centers around|(?:primary|main) (?:font|typeface) is)\s+([^,.]+)[,.]/i.exec(text)?.[1];
      const recommendedBefore = /^(.{2,40}?)\s+is the (?:default|primary|main) (?:font|typeface)\b/i.exec(text)?.[1];
      const recommendation = (recommendedAfter ?? recommendedBefore)?.trim();
      if (recommendation && isFontName(recommendation)) preferred ||= recommendation;
    }
  }
  return { ...(preferred ? { heading: preferred, body: preferred } : {}), ...fonts };
}

export function siteStyles(page: BrandDocument, styles: string, hasGuide: boolean): { colours: Partial<BrandColours>; fonts: BrandFonts } {
  const inline = page.nodes.filter((node) => node.tagName === "style")
    .flatMap((node) => node.childNodes.flatMap((child) => "value" in child ? [child.value] : []));
  const css = [styles, ...inline].join("\n");
  const variables = new Map<string, string>();
  let resolved = css;
  try {
    const tree = postcss.parse(css);
    tree.walkRules(/(?:^|,\s*):root(?:\s*,|$)/, (rule) => {
      if (rule.parent?.type !== "root") return;
      rule.walkDecls(/^--/, (decl) => { variables.set(decl.prop, decl.value); });
    });
    function expand(value: string, depth = 0): string {
      if (depth >= 4) return value;
      return value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (match, key, fallback) => expand(variables.get(key) ?? fallback ?? match, depth + 1));
    }
    tree.walkDecls((decl) => { decl.value = expand(decl.value); });
    resolved = tree.toString();
  } catch {
    // Malformed CSS can still contain readable colour metadata.
  }
  const colours = hasGuide ? {} : detectedColours(colourCounts(page.html, resolved));
  for (const [name, value] of variables) {
    const slot = colourSlot(name.replace(/[_-]+/g, " "));
    const hex = value.trim().startsWith("#") ? normaliseHex(value) : null;
    if (slot && hex && /\b(?:color|colour|brand|background|foreground)\b/i.test(name.replace(/[_-]+/g, " "))) colours[slot] = hex;
  }
  return { colours, fonts: pickFonts(page.html, resolved) };
}

function schemaLogos(page: BrandDocument): LogoCandidate[] {
  const found: LogoCandidate[] = [];
  for (const node of page.nodes.filter((node) => node.tagName === "script" && attr(node, "type") === "application/ld+json")) {
    const script = node.childNodes[0];
    if (!script || !("value" in script) || script.value.length > 200_000) continue;
    let data;
    try { data = JSON.parse(script.value); } catch { continue; }
    const entries = Array.isArray(data) ? data : [data, ...(Array.isArray(data?.["@graph"]) ? data["@graph"] : [])];
    for (const entry of entries) {
      const types = [entry?.["@type"]].flat();
      if (!types.some((type) => typeof type === "string" && /(?:Organization|Corporation|LocalBusiness|Brand)$/.test(type))) continue;
      const website = typeof entry.url === "string" ? brandUrl(entry.url, page.url) : null;
      if (website && !belongsToBrand(website, page.url)) continue;
      const raw = typeof entry.logo === "string" ? entry.logo : entry.logo?.contentUrl ?? entry.logo?.url;
      const url = typeof raw === "string" ? brandUrl(raw, page.url) : null;
      if (url) found.push({ kind: "url", url: url.href, why: "the logo declared by the website" });
    }
  }
  return found;
}

export function pageLogos(page: BrandDocument, official: boolean): LogoCandidate[] {
  const images = logoCandidates(page.html, page.url).filter((item) => item.why !== "the site's app icon");
  if (!official) return [...images.filter((item) => item.why.includes("header")), ...schemaLogos(page), ...images.filter((item) => !item.why.includes("header"))];
  const files = page.links
    .filter(({ url, label }) => /\.(?:svg|png|webp|jpe?g)$/i.test(url.pathname) && /logo|wordmark|logotype|lockup/i.test(url.pathname + " " + label))
    .sort((a, b) => logoScore(b.url.pathname + " " + b.label) - logoScore(a.url.pathname + " " + a.label))
    .map(({ url }) => ({ kind: "url" as const, url: url.href, why: "a logo file published on the brand page" }));
  const contentImages = page.nodes.filter((node) => node.tagName === "img" && inContent(node, false))
    .flatMap((node) => {
      const url = brandUrl(attr(node, "src") || attr(node, "data-src"), page.url);
      const label = attr(node, "alt") + " " + (url?.pathname.split("/").at(-1) ?? "");
      return url && /logo|wordmark|logotype|lockup/i.test(label) && !/\b(?:incorrect|example|partner|legacy|old)\b/i.test(label) ? [{ url, label }] : [];
    }).sort((a, b) => logoScore(b.label) - logoScore(a.label))
    .map(({ url }) => ({ kind: "url" as const, url: url.href, why: "a logo shown on the brand page" }));
  return [...files, ...contentImages, ...schemaLogos(page)];
}

function logoScore(value: string) {
  return (/\b(?:primary|main|core|wordmark|lockup|full[-_ ]colou?r)\b/i.test(value) ? 4 : 0)
    + (/\.svg\b/i.test(value) ? 2 : 0)
    - (/\b(?:white|reverse|inverted|monochrome|icon|incorrect|old|legacy)\b/i.test(value) ? 5 : 0);
}

export { stylesheetLinks };
