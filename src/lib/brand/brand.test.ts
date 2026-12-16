import assert from "node:assert/strict";
import test from "node:test";
import { brandVoiceText, checkLogo, cleanKit, colourCounts, contrast, initials, logoCandidates, logoDataUrl, normaliseHex, PALETTES, pageBrand, pickColours, pickFonts, readableOn, safeSvg, stylesheetLinks, svgDataUrl, voiceBlock, wordmarkSvg } from "./rules.ts";

const SITE = `<!doctype html><html><head>
<meta name="theme-color" content="#B5321E">
<link rel="stylesheet" href="/css/site.css"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Inter:wght@400;600&display=swap">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="icon" href="/favicon.ico">
<style>:root { --brand-primary: #b5321e; --accent-colour: #1f6feb; } body { font-family: "Inter", system-ui, sans-serif; color: #1a1a1a; background: #fffdf9 } h1, h2 { font-family: 'Playfair Display', Georgia, serif }</style>
</head><body><header><a href="/"><img class="site-logo" src="/img/logo.svg" alt="Acme"></a></header>
<p style="color: rgb(31, 111, 235)">Hi</p><img src="/hero.jpg" alt="Hero"></body></html>`;

test("brand: hex colours are tidied, and bad ones refused", () => {
  assert.equal(normaliseHex("#ABC"), "#aabbcc");
  assert.equal(normaliseHex("b5321eff"), "#b5321e");
  assert.equal(normaliseHex("red"), null);
});

test("brand: the main and second colour come from the theme colour and brand variables", () => {
  const { colours, found } = pickColours(colourCounts(SITE, ".button { background: #b5321e } .note { color: #1f6feb }"));
  assert.equal(found, true);
  assert.equal(colours.primary, "#b5321e");
  assert.equal(colours.accent, "#1f6feb");
  assert.equal(colours.dark, "#1a1a1a");
  assert.equal(colours.light, "#fffdf9");
  // A site with only greys has no brand colour to offer.
  assert.equal(pickColours(colourCounts("<style>body{color:#222;background:#fff}</style>", "")).found, false);
});

test("brand: fonts come from the heading and body rules, skipping system fonts", () => {
  assert.deepEqual(pickFonts(SITE, ""), { heading: "Playfair Display", body: "Inter" });
  assert.deepEqual(pickFonts("<style>body{font-family:-apple-system, BlinkMacSystemFont, sans-serif}</style>", ""), { heading: "", body: "" });
});

test("brand: logo candidates put the header logo first and skip tiny icons", () => {
  const found = logoCandidates(SITE, new URL("https://acme.example/"));
  assert.equal(found[0].kind === "url" && found[0].url, "https://acme.example/img/logo.svg");
  assert.equal(found[1].kind === "url" && found[1].url, "https://acme.example/apple-touch-icon.png");
  assert.equal(found.some((item) => item.kind === "url" && item.url.endsWith(".ico")), false);
  assert.equal(found.some((item) => item.kind === "url" && item.url.endsWith("hero.jpg")), false);
  assert.deepEqual(stylesheetLinks(SITE, new URL("https://acme.example/")), ["https://acme.example/css/site.css"]);
});

test("brand: SVG logos with scripts, handlers or outside links are refused", () => {
  assert.equal(safeSvg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10z"/></svg>'), true);
  assert.equal(safeSvg('<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg><use href="#a"/></svg>'), true);
  assert.equal(safeSvg("<svg><script>alert(1)</script></svg>"), false);
  assert.equal(safeSvg('<svg onload="alert(1)"></svg>'), false);
  assert.equal(safeSvg('<svg><a href="javascript:alert(1)"><text>x</text></a></svg>'), false);
  assert.equal(safeSvg('<svg><image href="https://evil.example/x.png"/></svg>'), false);
  assert.equal(safeSvg('<!DOCTYPE svg [<!ENTITY a "aaaa">]><svg/>'), false);
  assert.equal(safeSvg("<html><svg></svg></html>"), false);
});

test("brand: uploaded logos are checked for type, size and safety", () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const made = logoDataUrl("image/png", png);
  assert.ok("logo" in made && made.logo.startsWith("data:image/png;base64,"));
  assert.ok("error" in logoDataUrl("image/gif", png));
  assert.ok("error" in logoDataUrl("image/png", new Uint8Array(300_001)));
  assert.equal(checkLogo(null), null);
  assert.ok(typeof checkLogo("data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Pjwvc2NyaXB0Pjwvc3ZnPg==") === "object");
  assert.ok(typeof checkLogo("javascript:alert(1)") === "object");
});

test("brand: the text logo is a safe SVG with the name, initials and colours", () => {
  const colours = PALETTES[0].colours;
  for (const style of ["wordmark", "badge", "dot"] as const) {
    const svg = wordmarkSvg("Acme & <Studio>", colours, "Inter", style);
    assert.equal(safeSvg(svg), true, style);
    assert.match(svg, /Acme &amp; &lt;Studio&gt;/);
    assert.equal(checkLogo(svgDataUrl(svg)), svgDataUrl(svg));
  }
  assert.equal(initials("Acme Studio"), "AS");
  assert.equal(initials("merismos"), "M");
});

test("brand: every ready-made palette reads well", () => {
  for (const palette of PALETTES) {
    assert.ok(contrast(palette.colours.primary, readableOn(palette.colours.primary, palette.colours)) >= 4.5, palette.name);
    assert.ok(contrast(palette.colours.dark, palette.colours.light) >= 7, palette.name);
  }
});

test("brand: public pages fall back to the dark colour when the main one is too light on white", () => {
  assert.deepEqual(pageBrand({ logo: null, colours: { primary: "#b5321e", dark: "#111111", light: "#ffffff" } }), { logo: null, brand: "#b5321e", onBrand: "#ffffff" });
  assert.equal(pageBrand({ logo: null, colours: { primary: "#ffe66d", dark: "#111111", light: "#ffffff" } })?.brand, "#111111");
  assert.equal(pageBrand(null), null);
});

test("brand: the saved kit is tidied, and the voice becomes prompt lines", () => {
  const kit = cleanKit({ colours: { primary: "#B5321E", accent: "nope" }, fonts: { heading: "'Playfair Display', serif", body: "<script>" }, voice: { traits: ["plain", " warm "], use: "your numbers\none click", avoid: [], examples: "Line one\n\nLine two" } });
  assert.equal(kit.colours.primary, "#b5321e");
  assert.equal(kit.colours.accent, "#2563eb");
  assert.deepEqual(kit.fonts, { heading: "Playfair Display", body: "" });
  assert.deepEqual(kit.voice.use, ["your numbers", "one click"]);
  assert.deepEqual(kit.voice.examples, ["Line one", "Line two"]);
  const text = brandVoiceText({ voice: { ...kit.voice, summary: "Plain and warm." } });
  assert.match(text, /Tone: plain, warm/);
  assert.match(voiceBlock(text), /^How the business sounds/);
  assert.equal(voiceBlock(""), "");
});
