import assert from "node:assert/strict";
import test from "node:test";
import { readBrandFromWebsite } from "./read.ts";
import { cleanBrandEvidence, cleanKit, DEFAULT_COLOURS } from "./rules.ts";
import { kitFromRow } from "./store.ts";

const home = "https://www.studio-example.com/";
const guide = "https://brand.studio-example.com/brand";
const colours = guide + "/colours";
const typography = guide + "/typography";
const logo = guide + "/primary-logo.svg";
const logoSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="40"><rect width="100" height="40" fill="#912e4e"/></svg>';

type Fixture = Record<string, string | { body: string; type: string }>;

function fixture(pages: Fixture, hits: string[] = []): Parameters<typeof readBrandFromWebsite>[2] {
  return async (url, _accept, options) => {
    hits.push(url.href);
    assert.ok(options?.allowUrl?.(url));
    const file = pages[url.href];
    if (!file) return null;
    const type = typeof file === "string" ? "text/html" : file.type;
    return new Response(typeof file === "string" ? file : file.body, { headers: { "Content-Type": type } });
  };
}

test("a linked official brand guide supplies the logo, colours and fonts before homepage styles", async () => {
  const found = await readBrandFromWebsite(new URL(home), undefined, fixture({
    [home]: '<meta name="theme-color" content="#0066ff"><style>body {font-family: Inter}</style><footer><a href="' + guide + '">Brand guidelines</a></footer>',
    [guide]: '<h1>Brand Guidelines</h1><a href="/brand/colours">Colours</a><a href="/brand/typography">Typography</a><a href="/brand/primary-logo.svg">Download primary logo</a>',
    [colours]: '<h1>Brand colours</h1><table><tr><td>Accent</td><td>#edbf27</td></tr><tr><td>Primary</td><td>#912e4e</td></tr><tr><td>Dark</td><td>#201119</td></tr><tr><td>Light</td><td>#fffbee</td></tr></table>',
    [typography]: '<h1>Typography</h1><h2>Headings</h2><p>Space Grotesk</p><h2>Body</h2><p>Manrope</p>',
    [logo]: { body: logoSvg, type: "image/svg+xml" },
  }));
  assert.equal(found.sourceUrl, guide);
  assert.deepEqual(found.colours, { primary: "#912e4e", accent: "#edbf27", dark: "#201119", light: "#fffbee" });
  assert.deepEqual(found.fonts, { heading: "Space Grotesk", body: "Manrope" });
  assert.ok(found.logo);
  assert.deepEqual(found.evidence, { colours: { primary: colours, accent: colours, dark: colours, light: colours }, fonts: { heading: typography, body: typography }, logo: guide });
});

test("a manually supplied sibling brand page works when the project homepage is unavailable", async () => {
  const manual = new URL("/external-design-book", guide);
  const hits: string[] = [];
  const found = await readBrandFromWebsite(new URL(home), manual, fixture({
    [manual.href]: '<h1>Visual identity</h1><p>Accent: #edbf27</p><h2>Typography</h2><h3>Primary typeface</h3><p>Studio Sans is the default typeface for brand materials.</p>',
  }, hits));
  assert.equal(found.sourceUrl, manual.href);
  assert.equal(found.colours.primary, DEFAULT_COLOURS.primary);
  assert.equal(found.colours.accent, "#edbf27");
  assert.deepEqual(found.evidence.colours, { accent: manual.href });
  assert.deepEqual(found.fonts, { heading: "Studio Sans", body: "Studio Sans" });
  assert.equal(hits.length, 2);
});

test("a thin homepage supplies explicit stylesheet fonts without inventing a logo or colour", async () => {
  const css = home + "main.css";
  const found = await readBrandFromWebsite(new URL(home), undefined, fixture({
    [home]: '<link href="/main.css" rel="stylesheet"><link rel="apple-touch-icon" href="/icon.png"><header><img alt="Example logo" src="/broken.png"></header>',
    [css]: { type: "text/css", body: ':root{--heading:"Space Grotesk";--copy:"DM Sans"} body{font-family:var(--copy),sans-serif} h1{font-family:var(--heading),sans-serif}' },
    [home + "broken.png"]: { type: "image/png", body: "broken" },
  }));
  assert.deepEqual(found.fonts, { heading: "Space Grotesk", body: "DM Sans" });
  assert.deepEqual(found.evidence, { colours: {}, fonts: { heading: home, body: home }, logo: null });
  assert.equal(found.logo, null);
});

test("an unrelated guide cannot impersonate the project's official brand", async () => {
  const unrelatedGuide = new URL("https://another-studio.com/brand");
  const hits: string[] = [];
  await assert.rejects(readBrandFromWebsite(new URL(home), unrelatedGuide, fixture({ [home]: "<h1>Studio</h1>" }, hits)), /project’s website/);
  assert.deepEqual(hits, [home]);
});

test("a multi-colour brand palette and a secondary mono font do not replace ambiguous fields", async () => {
  const brand = "https://design.studio-example.com/brand-design/";
  const palette = brand + "colour";
  const fonts = brand + "typography";
  const charts = "https://design.studio-example.com/data-visualization/color/";
  const hits: string[] = [];
  const found = await readBrandFromWebsite(new URL(home), new URL(brand), fixture({
    [home]: '<style>body {color: #171717; background: #8b9eb9}</style>',
    [brand]: '<h1>Brand Guidelines</h1><a href="' + palette + '">Colour</a><a href="' + fonts + '">Typography</a><a href="' + charts + '">Color</a>',
    [palette]: '<h1>Color</h1><h2>Primary color palette</h2><p>White #FFFFFF</p><p>Logo Orange #FCA326</p><p>Signature violet purple #7759C2</p>',
    [fonts]: '<h1>Typography</h1><h2>Primary typeface</h2><p>Studio Sans is the default typeface for all materials.</p><h3>Studio Sans usage</h3><h2>Secondary typeface</h2><h3>Studio Mono usage</h3>',
    [charts]: '<h1>Data visualization</h1><p>Primary: #F0B000</p>',
  }, hits));
  assert.equal(hits.includes(charts), false);
  assert.equal(found.colours.primary, "#7759c2");
  assert.equal(found.evidence.colours.accent, undefined);
  assert.deepEqual(found.fonts, { heading: "Studio Sans", body: "Studio Sans" });
});

test("the evidence saved alongside each kit is validated and older rows still load", () => {
  const row = { colours: { primary: "#912e4e" }, fonts: { heading: "Space Grotesk" }, voice: null, logo: null, logo_source: null, source_url: home, updated_at: "2026-12-31" };
  assert.equal(kitFromRow(row).colours.primary, "#912e4e");
  assert.deepEqual(kitFromRow(row).evidence, { colours: {}, fonts: {}, logo: null });
  const evidence = cleanBrandEvidence({ colours: { primary: colours, accent: "javascript:void(0)" }, fonts: { heading: typography }, logo: "https://user:pass@studio-example.com/" });
  assert.deepEqual(kitFromRow({ ...row, source_details: evidence }).evidence, { colours: { primary: colours }, fonts: { heading: typography }, logo: null });
  assert.equal(cleanKit({ fonts: { heading: "Arial" } }).fonts.heading, "Arial");
});
