/**
 * The brand kit: colours, fonts, logo and tone of voice. Everything here is
 * pure (reading a website's HTML and CSS, presets, the text logo, checks), so
 * it's tested without a network or a database.
 */

export type BrandColours = { primary: string; accent: string; dark: string; light: string };
export type BrandFonts = { heading: string; body: string };
export type BrandEvidence = {
  colours: Partial<Record<keyof BrandColours, string>>;
  fonts: Partial<Record<keyof BrandFonts, string>>;
  logo: string | null;
};
export type BrandVoice = { summary: string; traits: string[]; use: string[]; avoid: string[]; examples: string[] };
export type LogoSource = "website" | "upload" | "made";

export type BrandKit = {
  colours: BrandColours;
  fonts: BrandFonts;
  logo: string | null;
  logoSource: LogoSource | null;
  voice: BrandVoice;
  sourceUrl: string | null;
  evidence?: BrandEvidence;
  updatedAt: string | null;
};

export const BRAND_LIMITS = { logoBytes: 300_000, logoChars: 420_000, fontName: 40, voiceItem: 200, voiceItems: 8, summary: 300 } as const;

export const DEFAULT_COLOURS: BrandColours = { primary: "#1f2937", accent: "#2563eb", dark: "#111111", light: "#ffffff" };
export const EMPTY_VOICE: BrandVoice = { summary: "", traits: [], use: [], avoid: [], examples: [] };
export const EMPTY_EVIDENCE: BrandEvidence = { colours: {}, fonts: {}, logo: null };

export function cleanBrandSource(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  const url = URL.parse(value);
  return url && ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
}

export function cleanBrandEvidence(value: unknown): BrandEvidence {
  const input = value as Partial<BrandEvidence> | null | undefined;
  const colours: BrandEvidence["colours"] = {};
  const fonts: BrandEvidence["fonts"] = {};
  for (const key of Object.keys(DEFAULT_COLOURS) as (keyof BrandColours)[]) {
    const url = cleanBrandSource(input?.colours?.[key]);
    if (url) colours[key] = url;
  }
  for (const key of ["heading", "body"] as const) {
    const url = cleanBrandSource(input?.fonts?.[key]);
    if (url) fonts[key] = url;
  }
  return { colours, fonts, logo: cleanBrandSource(input?.logo) };
}

export function emptyKit(): BrandKit {
  return { colours: { ...DEFAULT_COLOURS }, fonts: { heading: "", body: "" }, logo: null, logoSource: null, voice: { ...EMPTY_VOICE }, sourceUrl: null, updatedAt: null };
}

/** Ready-made palettes for a business without a website. Each passes 4.5:1 for light text on the main colour. */
export const PALETTES: { name: string; colours: BrandColours }[] = [
  { name: "Ink and red", colours: { primary: "#b5321e", accent: "#1f2937", dark: "#141110", light: "#fbf8f4" } },
  { name: "Navy and gold", colours: { primary: "#1e3a5f", accent: "#b7791f", dark: "#0f1a2a", light: "#f8f6f1" } },
  { name: "Forest", colours: { primary: "#25603f", accent: "#c2410c", dark: "#10241a", light: "#f6f8f4" } },
  { name: "Plum", colours: { primary: "#6b2d5c", accent: "#0f766e", dark: "#24101f", light: "#faf6f9" } },
  { name: "Ocean", colours: { primary: "#0b5a7a", accent: "#d97706", dark: "#0a1f2b", light: "#f5f9fb" } },
  { name: "Charcoal and lime", colours: { primary: "#2b2f33", accent: "#4d7c0f", dark: "#121416", light: "#f7f7f5" } },
  { name: "Terracotta", colours: { primary: "#9a3f22", accent: "#335c67", dark: "#2a160f", light: "#fbf6f2" } },
  { name: "Violet", colours: { primary: "#4c3a9e", accent: "#be185d", dark: "#17122e", light: "#f8f7fd" } },
];

/** Fonts to pick from when the website doesn't say. */
export const FONT_CHOICES = ["Inter", "Manrope", "DM Sans", "Work Sans", "Poppins", "Montserrat", "Space Grotesk", "IBM Plex Sans", "Lora", "Merriweather", "Playfair Display", "Source Serif 4"] as const;

/* Colour maths ------------------------------------------------------------- */

/** "#ABC", "#aabbcc", "#aabbccff" → "#aabbcc"; anything else → null. */
export function normaliseHex(value: string): string | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value.trim());
  if (!match) return null;
  let hex = match[1].toLowerCase();
  if (hex.length === 3 || hex.length === 4) hex = hex.slice(0, 3).split("").map((c) => c + c).join("");
  return `#${hex.slice(0, 6)}`;
}

function rgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Hue (0–360), saturation and lightness (0–1). */
export function hsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = rgb(hex).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return { h, s, l };
}

const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const isColourful = (hex: string) => {
  const { s, l } = hsl(hex);
  return s >= 0.25 && l >= 0.15 && l <= 0.85;
};

/** The text colour that reads best on a background: the kit's dark or light. */
export function readableOn(background: string, colours: Pick<BrandColours, "dark" | "light">): string {
  return contrast(background, colours.light) >= contrast(background, colours.dark) ? colours.light : colours.dark;
}

/* Reading a website -------------------------------------------------------- */

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("")}`;
}

/** Every colour written in CSS or inline styles, weighted: the theme colour and brand variables count most. */
export function colourCounts(html: string, css: string): Map<string, number> {
  const counts = new Map<string, number>();
  const add = (hex: string | null, weight: number) => {
    if (hex) counts.set(hex, (counts.get(hex) ?? 0) + weight);
  };
  for (const match of html.matchAll(/<meta[^>]+name=["']theme-color["'][^>]*>/gi)) {
    add(normaliseHex(/content=["']([^"']+)["']/i.exec(match[0])?.[1] ?? ""), 12);
  }
  const styles = [css, ...[...html.matchAll(/style=["']([^"']*)["']/gi)].map((m) => m[1]), ...[...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1])].join("\n");
  for (const match of styles.matchAll(/--([\w-]*(?:primary|brand|accent|main)[\w-]*)\s*:\s*(#[0-9a-f]{3,8})\b/gi)) add(normaliseHex(match[2]), 8);
  for (const match of styles.matchAll(/#[0-9a-f]{3,8}\b/gi)) add(normaliseHex(match[0]), 1);
  for (const match of styles.matchAll(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:\s*[,/]\s*([\d.]+%?))?\s*\)/gi)) {
    const alpha = match[4] ? (match[4].endsWith("%") ? Number(match[4].slice(0, -1)) / 100 : Number(match[4])) : 1;
    if (alpha >= 0.5) add(rgbToHex(Number(match[1]), Number(match[2]), Number(match[3])), 1);
  }
  return counts;
}

/** The main and second colour, plus the darkest and lightest the site really uses. */
export function pickColours(counts: Map<string, number>): { colours: BrandColours; found: boolean } {
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
  const colourful = ranked.filter(isColourful);
  const primary = colourful[0];
  const accent = primary
    ? colourful.find((hex) => hex !== primary && (hueGap(hsl(hex).h, hsl(primary).h) >= 30 || Math.abs(hsl(hex).l - hsl(primary).l) >= 0.25))
    : undefined;
  const dark = ranked.find((hex) => hsl(hex).l < 0.2) ?? DEFAULT_COLOURS.dark;
  const light = ranked.find((hex) => hsl(hex).l > 0.92) ?? DEFAULT_COLOURS.light;
  return {
    colours: { primary: primary ?? dark, accent: accent ?? primary ?? DEFAULT_COLOURS.accent, dark, light },
    found: Boolean(primary),
  };
}

const GENERIC_FONTS = new Set(["sans-serif", "serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "-apple-system", "blinkmacsystemfont", "segoe ui", "roboto", "helvetica", "helvetica neue", "arial", "inherit", "initial", "unset", "apple color emoji", "segoe ui emoji", "segoe ui symbol", "noto color emoji", "times new roman", "georgia", "courier new"]);

function firstFamily(value: string): string | null {
  for (const part of value.split(",")) {
    const name = part.trim().replace(/^["']|["']$/g, "").replace(/\s*!important$/i, "").trim();
    if (!name || name.startsWith("var(") || GENERIC_FONTS.has(name.toLowerCase())) continue;
    if (name.length > BRAND_LIMITS.fontName || !/^[\p{L}\p{N} .'-]+$/u.test(name)) continue;
    return name;
  }
  return null;
}

function savedFamily(value: string): string {
  return firstFamily(value) ?? (GENERIC_FONTS.has(value.toLowerCase()) ? value : "");
}

/** The heading and body fonts: from h1–h3 and body rules first, then Google Fonts links, then the most used. */
export function pickFonts(html: string, css: string): BrandFonts {
  const all = `${css}\n${[...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n")}`;
  const counts = new Map<string, number>();
  const add = (name: string | null, weight: number) => {
    if (name) counts.set(name, (counts.get(name) ?? 0) + weight);
  };
  for (const link of html.matchAll(/fonts\.googleapis\.com\/css2?\?([^"'\s>]+)/gi)) {
    for (const family of new URLSearchParams(link[1].replace(/&amp;/g, "&")).getAll("family")) {
      add(firstFamily(family.split(":")[0]), 3);
    }
  }
  for (const face of all.matchAll(/@font-face\s*\{[^}]*font-family\s*:\s*([^;}]+)/gi)) add(firstFamily(face[1]), 2);
  for (const decl of all.matchAll(/font-family\s*:\s*([^;}]+)/gi)) add(firstFamily(decl[1]), 1);
  const ruleFont = (selector: RegExp) => {
    for (const rule of all.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      if (!selector.test(rule[1])) continue;
      const decl = /font-family\s*:\s*([^;}]+)/i.exec(rule[2]);
      const name = decl ? firstFamily(decl[1]) : null;
      if (name) return name;
    }
    return null;
  };
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const body = ruleFont(/(^|[\s,}])(body|html)\s*($|[,{\s])/i) ?? top;
  const heading = ruleFont(/(^|[\s,}])h[1-3]\b/i) ?? body;
  return { heading, body };
}

const absolute = (value: string, base: URL) => {
  try {
    const url = new URL(value.replace(/&amp;/g, "&").trim(), base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
};

export type LogoCandidate = { kind: "url"; url: string; why: string } | { kind: "svg"; svg: string; why: string };

/** Where the logo probably is, best first: a header image or SVG named "logo", then the large app icon. */
export function logoCandidates(html: string, base: URL): LogoCandidate[] {
  const found: LogoCandidate[] = [];
  const header = /<header[\s\S]*?<\/header>/i.exec(html)?.[0] ?? "";
  const scan = (source: string, why: string) => {
    for (const img of source.matchAll(/<img\b[^>]*>/gi)) {
      const tag = img[0];
      if (!/logo/i.test(tag)) continue;
      const src = /\ssrc=["']([^"']+)["']/i.exec(tag)?.[1];
      const url = src && !src.startsWith("data:") ? absolute(src, base) : null;
      if (url) found.push({ kind: "url", url, why });
    }
    for (const svg of source.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi)) {
      const open = /<svg\b[^>]*>/i.exec(svg[0])?.[0] ?? "";
      if (/logo/i.test(open) && svg[0].length <= 60_000) found.push({ kind: "svg", svg: svg[0], why });
    }
  };
  scan(header, "the logo in the site's header");
  scan(html, "an image named logo");
  const icons = [...html.matchAll(/<link\b[^>]*rel=["'][^"']*(apple-touch-icon|icon)[^"']*["'][^>]*>/gi)]
    .map((match) => {
      const href = /href=["']([^"']+)["']/i.exec(match[0])?.[1] ?? "";
      const size = Number(/sizes=["'](\d+)x\d+["']/i.exec(match[0])?.[1] ?? (match[1].toLowerCase() === "apple-touch-icon" ? 180 : 32));
      return { url: href && !href.endsWith(".ico") && !href.startsWith("data:") ? absolute(href, base) : null, size };
    })
    .filter((icon): icon is { url: string; size: number } => Boolean(icon.url) && icon.size >= 96)
    .sort((a, b) => b.size - a.size);
  for (const icon of icons) found.push({ kind: "url", url: icon.url, why: "the site's app icon" });
  const seen = new Set<string>();
  return found.filter((item) => {
    const key = item.kind === "url" ? item.url : item.svg.slice(0, 200);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Stylesheets the page links to, in order. */
export function stylesheetLinks(html: string, base: URL, limit = 3): string[] {
  const links = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((match) => match[0])
    .filter((tag) => /rel=["'][^"']*stylesheet/i.test(tag))
    .map((tag) => /href=["']([^"']+)["']/i.exec(tag)?.[1] ?? "")
    .filter((href) => href && !/fonts\.googleapis\.com/i.test(href))
    .map((href) => absolute(href, base))
    .filter((url): url is string => Boolean(url));
  return [...new Set(links)].slice(0, limit);
}

/* Logos ------------------------------------------------------------------- */

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"] as const;

/** An SVG that can't run anything when opened on its own: no scripts, event handlers, outside links or embedded HTML. */
export function safeSvg(svg: string): boolean {
  if (!/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<!doctype[^>[]*>\s*)*<svg[\s>]/i.test(svg)) return false;
  // A DOCTYPE with its own definitions can expand entities; plain ones are fine.
  if (/<script|<foreignobject|<iframe|<object|<embed|<!entity|<!doctype[^>]*\[/i.test(svg)) return false;
  if (/\son[a-z]+\s*=/i.test(svg)) return false;
  if (/javascript:|data:text\/html/i.test(svg)) return false;
  // Links may only point inside the file (#id) or at embedded images.
  for (const match of svg.matchAll(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi)) {
    if (!match[1].startsWith("#") && !/^data:image\/(png|jpeg|webp);base64,/i.test(match[1])) return false;
  }
  return true;
}

/** Turns bytes into the kit's logo, or says why it can't be used. */
export function logoDataUrl(type: string, bytes: Uint8Array): { logo: string } | { error: string } {
  const mime = type.split(";")[0].trim().toLowerCase();
  if (!(LOGO_TYPES as readonly string[]).includes(mime)) return { error: "Use a PNG, JPG, WebP or SVG file." };
  if (bytes.byteLength === 0) return { error: "That file is empty." };
  if (bytes.byteLength > BRAND_LIMITS.logoBytes) return { error: "Keep the logo under 300 KB." };
  if (mime === "image/svg+xml" && !safeSvg(new TextDecoder().decode(bytes))) return { error: "This SVG has scripts or outside links in it. Export it again as a plain SVG or PNG." };
  return { logo: `data:${mime};base64,${Buffer.from(bytes).toString("base64")}` };
}

/** Checks a logo the browser sends back: the right shape, size and, for SVG, safe. */
export function checkLogo(value: string | null): string | null | { error: string } {
  if (value === null || value === "") return null;
  const match = /^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match || value.length > BRAND_LIMITS.logoChars) return { error: "The logo must be a PNG, JPG, WebP or SVG under 300 KB." };
  const result = logoDataUrl(match[1], new Uint8Array(Buffer.from(match[2], "base64")));
  return "error" in result ? result : result.logo;
}

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type WordmarkStyle = "wordmark" | "badge" | "dot";
export const WORDMARK_STYLES: { key: WordmarkStyle; label: string }[] = [
  { key: "wordmark", label: "Name" },
  { key: "badge", label: "Initials and name" },
  { key: "dot", label: "Name and dot" },
];

/** Up to two initials: "Acme Studio" → "AS", "merismos" → "M". */
export function initials(name: string): string {
  const words = name.trim().split(/[\s\-_.]+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  return words.slice(0, 2).map((word) => [...word][0].toUpperCase()).join("") || "?";
}

/** A simple text logo as SVG, from the name, the kit's colours and heading font. */
export function wordmarkSvg(name: string, colours: BrandColours, font: string, style: WordmarkStyle): string {
  const text = name.trim().slice(0, 40) || "Your business";
  const family = escapeXml(`${font ? `'${font.replace(/'/g, "")}', ` : ""}Helvetica, Arial, sans-serif`);
  const size = 64;
  const textWidth = Math.ceil([...text].length * size * 0.6);
  const ink = colours.primary;
  if (style === "badge") {
    const mark = escapeXml(initials(text));
    const width = 96 + 24 + textWidth + 8;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="96" viewBox="0 0 ${width} 96"><rect width="96" height="96" rx="12" fill="${colours.primary}"/><text x="48" y="64" text-anchor="middle" font-family="${family}" font-size="44" font-weight="700" fill="${readableOn(colours.primary, colours)}">${mark}</text><text x="120" y="68" font-family="${family}" font-size="${size}" font-weight="650" fill="${colours.dark}">${escapeXml(text)}</text></svg>`;
  }
  if (style === "dot") {
    const width = textWidth + 40;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="96" viewBox="0 0 ${width} 96"><text x="0" y="68" font-family="${family}" font-size="${size}" font-weight="700" fill="${colours.dark}">${escapeXml(text)}</text><circle cx="${textWidth + 20}" cy="62" r="9" fill="${colours.accent}"/></svg>`;
  }
  const width = textWidth + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="96" viewBox="0 0 ${width} 96"><text x="0" y="68" font-family="${family}" font-size="${size}" font-weight="700" fill="${ink}">${escapeXml(text)}</text></svg>`;
}

/** Works in the browser and on the server alike. */
export function svgDataUrl(svg: string): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(svg)) binary += String.fromCharCode(byte);
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

/* Saving ------------------------------------------------------------------- */

const cleanText = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanList = (value: unknown) =>
  (Array.isArray(value) ? value : String(value ?? "").split(/\n|,(?=\s)/))
    .map((item) => cleanText(item, BRAND_LIMITS.voiceItem))
    .filter(Boolean)
    .slice(0, BRAND_LIMITS.voiceItems);

/** Tidies what the editor sends. Colours that aren't colours fall back to the defaults. */
export function cleanKit(input: { colours?: Partial<Record<keyof BrandColours, unknown>>; fonts?: Partial<Record<keyof BrandFonts, unknown>>; voice?: Partial<Record<keyof BrandVoice, unknown>> }): Pick<BrandKit, "colours" | "fonts" | "voice"> {
  const colour = (key: keyof BrandColours) => normaliseHex(String(input.colours?.[key] ?? "")) ?? DEFAULT_COLOURS[key];
  const font = (key: keyof BrandFonts) => savedFamily(String(input.fonts?.[key] ?? "").trim());
  return {
    colours: { primary: colour("primary"), accent: colour("accent"), dark: colour("dark"), light: colour("light") },
    fonts: { heading: font("heading"), body: font("body") },
    voice: {
      summary: cleanText(input.voice?.summary, BRAND_LIMITS.summary),
      traits: cleanList(input.voice?.traits),
      use: cleanList(input.voice?.use),
      avoid: cleanList(input.voice?.avoid),
      examples: (Array.isArray(input.voice?.examples) ? input.voice.examples : String(input.voice?.examples ?? "").split("\n")).map((item) => cleanText(item, 280)).filter(Boolean).slice(0, 5),
    },
  };
}

/** How the business sounds, for every writing prompt. Empty when no voice is set. */
export function brandVoiceText(kit: Pick<BrandKit, "voice">): string {
  const { voice } = kit;
  const lines = [
    voice.summary ? `- ${voice.summary}` : "",
    voice.traits.length ? `- Tone: ${voice.traits.join(", ")}` : "",
    voice.use.length ? `- Words and phrases it uses: ${voice.use.join(", ")}` : "",
    voice.avoid.length ? `- Never: ${voice.avoid.join(", ")}` : "",
    voice.examples.length ? `- Lines that sound right:\n${voice.examples.map((line) => `  "${line}"`).join("\n")}` : "",
  ].filter(Boolean);
  return lines.join("\n");
}

/** The tone-of-voice lines for a writing prompt, or nothing. */
export function voiceBlock(voice?: string): string {
  return voice ? `How the business sounds (write in this tone):\n${voice}\n\n` : "";
}

export type PageBrand = { logo: string | null; brand: string; onBrand: string };

/** What a public page needs: the logo, and a brand colour that reads on white (else the dark one). */
export function pageBrand(kit: { logo: string | null; colours: Partial<BrandColours> | null } | null): PageBrand | null {
  if (!kit) return null;
  const colours = { ...DEFAULT_COLOURS, ...(kit.colours ?? {}) };
  const brand = contrast(colours.primary, "#ffffff") >= 3 ? colours.primary : colours.dark;
  return { logo: kit.logo, brand, onBrand: readableOn(brand, colours) };
}

/** Has the owner set anything up yet? */
export function kitIsEmpty(kit: BrandKit): boolean {
  return !kit.logo && !kit.updatedAt;
}
