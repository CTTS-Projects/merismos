"use client";

import { ActionButton } from "@/components/action-button";
import { useMemo, useRef, useState, useTransition } from "react";
import { saveBrandKit } from "@/app/actions/brand";
import { Icon } from "@/components/icon";
import { contrast, EMPTY_EVIDENCE, FONT_CHOICES, PALETTES, readableOn, safeSvg, svgDataUrl, wordmarkSvg, WORDMARK_STYLES, type BrandColours, type BrandEvidence, type BrandFonts, type BrandKit, type BrandVoice, type LogoSource } from "@/lib/brand/rules";

/**
 * The brand kit: read from the website, or set by hand. Colours, fonts, the
 * logo (found, uploaded or a simple text logo made here) and the tone of
 * voice. Nothing changes until Save.
 */

const COLOUR_LABELS: { key: keyof BrandColours; label: string; hint: string }[] = [
  { key: "primary", label: "Main", hint: "Buttons, headings, the video background" },
  { key: "accent", label: "Second", hint: "Highlights and small details" },
  { key: "dark", label: "Dark", hint: "Text on light backgrounds" },
  { key: "light", label: "Light", hint: "Backgrounds and text on dark" },
];

type Found = { colours: BrandColours; fonts: BrandFonts; logo: string | null; sourceUrl: string; evidence: BrandEvidence };

const lines = (items: string[]) => items.join("\n");
const fromLines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
const fileExt = (logo: string) => (/^data:image\/svg/.test(logo) ? "svg" : /^data:image\/jpeg/.test(logo) ? "jpg" : /^data:image\/webp/.test(logo) ? "webp" : "png");

function SourceLink({ href, label }: { href?: string | null; label: string }) {
  return href ? <a className="brand-source-link" href={href} target="_blank" rel="noreferrer" aria-label={`View source for ${label}`}>View source</a> : null;
}

export function BrandKitEditor({ initial, workspaceId, aiReady, domain, company }: { initial: BrandKit; workspaceId?: string; aiReady: boolean; domain: string | null; company: string }) {
  const live = Boolean(workspaceId);
  const [colours, setColours] = useState<BrandColours>(initial.colours);
  const [fonts, setFonts] = useState<BrandFonts>(initial.fonts);
  const [logo, setLogo] = useState<string | null>(initial.logo);
  const [logoSource, setLogoSource] = useState<LogoSource | null>(initial.logoSource);
  const [sourceUrl, setSourceUrl] = useState<string | null>(initial.sourceUrl);
  const [evidence, setEvidence] = useState(initial.evidence ?? EMPTY_EVIDENCE);
  const [brandPage, setBrandPage] = useState("");
  const [summary, setSummary] = useState(initial.voice.summary);
  const [traits, setTraits] = useState(initial.voice.traits.join(", "));
  const [use, setUse] = useState(lines(initial.voice.use));
  const [avoid, setAvoid] = useState(lines(initial.voice.avoid));
  const [examples, setExamples] = useState(lines(initial.voice.examples));
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(initial.updatedAt);
  const [found, setFound] = useState<{ count: number; url: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [writingVoice, setWritingVoice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const touch = () => setDirty(true);
  const madeLogos = useMemo(() => WORDMARK_STYLES.map((style) => ({ ...style, url: svgDataUrl(wordmarkSvg(company, colours, fonts.heading, style.key)) })), [company, colours, fonts.heading]);
  const onMain = readableOn(colours.primary, colours);
  const mainContrast = contrast(colours.primary, onMain);
  const textContrast = contrast(colours.light, colours.dark);

  async function readWebsite() {
    setReadError(null);
    setFound(null);
    setReading(true);
    try {
      const response = await fetch("/api/brand/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandPage, workspaceId }),
      });
      const data = (await response.json()) as Found & { error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? "Couldn't read your website.");
      const colourKeys = Object.keys(data.evidence.colours) as (keyof BrandColours)[];
      const fontKeys = Object.keys(data.evidence.fonts) as (keyof BrandFonts)[];
      const useLogo = Boolean(data.logo && data.evidence.logo && (!logoSource || logoSource === "website"));
      const count = colourKeys.length + fontKeys.length + Number(useLogo);
      setFound({ count, url: data.sourceUrl });
      if (!count) return;
      setColours((current) => ({ ...current, ...Object.fromEntries(colourKeys.map((key) => [key, data.colours[key]])) }));
      setFonts((current) => ({ ...current, ...Object.fromEntries(fontKeys.map((key) => [key, data.fonts[key]])) }));
      if (useLogo) {
        setLogo(data.logo);
        setLogoSource("website");
      }
      setEvidence((current) => ({
        colours: { ...current.colours, ...data.evidence.colours },
        fonts: { ...current.fonts, ...data.evidence.fonts },
        logo: useLogo ? data.evidence.logo : current.logo,
      }));
      setSourceUrl(data.sourceUrl);
      touch();
    } catch (caught) {
      setReadError(caught instanceof Error ? caught.message : "Couldn't read your website.");
    } finally {
      setReading(false);
    }
  }

  async function writeVoice() {
    setError(null);
    setWritingVoice(true);
    try {
      const response = await fetch("/api/brand/voice", { method: "POST" });
      const data = (await response.json()) as { voice?: BrandVoice; error?: string };
      if (!response.ok || !data.voice) throw new Error(data.error ?? "Writing your tone of voice failed.");
      setSummary(data.voice.summary);
      setTraits(data.voice.traits.join(", "));
      setUse(lines(data.voice.use));
      setAvoid(lines(data.voice.avoid));
      setExamples(lines(data.voice.examples));
      touch();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Writing your tone of voice failed.");
    } finally {
      setWritingVoice(false);
    }
  }

  async function upload(file: File | undefined) {
    setLogoError(null);
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(file.type)) return setLogoError("Use a PNG, JPG, WebP or SVG file.");
    if (file.size > 300_000) return setLogoError("Keep the logo under 300 KB.");
    if (file.type === "image/svg+xml" && !safeSvg(await file.text())) return setLogoError("This SVG has scripts or outside links in it. Export it again as a plain SVG or PNG.");
    const reader = new FileReader();
    reader.onload = () => {
      setLogo(String(reader.result));
      setLogoSource("upload");
      setEvidence((current) => ({ ...current, logo: null }));
      touch();
    };
    reader.readAsDataURL(file);
  }

  async function downloadPng() {
    if (!logo) return;
    const image = new Image();
    image.src = logo;
    await image.decode().catch(() => {});
    const scale = 1024 / Math.max(image.naturalWidth || 1024, 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((image.naturalWidth || 1024) * scale);
    canvas.height = Math.round((image.naturalHeight || 256) * scale);
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${company.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "logo"}-logo.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }, "image/png");
  }

  function save() {
    setError(null);
    startSaving(async () => {
      const result = await saveBrandKit({
        workspaceId,
        colours,
        fonts,
        logo,
        logoSource,
        sourceUrl,
        evidence,
        voice: { summary, traits: traits.split(",").map((item) => item.trim()).filter(Boolean), use: fromLines(use), avoid: fromLines(avoid), examples: fromLines(examples) },
      });
      if (!result.ok) return setError(result.error);
      setSavedAt(result.savedAt);
      setDirty(false);
    });
  }

  return (
    <div className="brand-kit">
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Read it from your website</h2>
            <p>{domain ? `Find colours, fonts and logos for ${domain}. If your website has brand guidelines, Merismos checks those first.` : "Add a website in Business profile to import your brand details, or fill them in below."}</p>
          </div>
        </div>
        <div className="tool-body">
          {live && domain ? (
            <label className="field">
              <span>Brand page URL <em>(optional)</em></span>
              <input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={2048} placeholder="https://example.com/brand" value={brandPage} onChange={(event) => setBrandPage(event.target.value)} disabled={reading} />
            </label>
          ) : null}
          <div className="tool-actions">
            <ActionButton className="button button-primary" onClick={() => void readWebsite()} busy={reading} busyLabel="Checking brand sources…" disabled={!live || !domain || saving}>
              Read from my website <Icon name="arrowRight" size={16} />
            </ActionButton>
          </div>
          {found ? (
            <p className={`inline-notice${found.count ? " done" : ""}`} role="status">
              <Icon name={found.count ? "check" : "layers"} size={15} />
              <span>
                {found.count ? `Filled ${found.count} brand ${found.count === 1 ? "field" : "fields"}. Review below and save.` : "No additional brand details were found. You can fill in the kit below."}{" "}
                <SourceLink href={found.url} label="the page checked first" />
              </span>
            </p>
          ) : null}
          {readError ? <p className="form-error" role="alert">{readError}</p> : null}
          {!found && !reading && sourceUrl ? <p className="muted">Last import <SourceLink href={sourceUrl} label="the last brand import" /></p> : null}
        </div>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>Logo</h2><p>Shown on your landing pages and media kit.</p></div></div>
        <div className="tool-body">
          {logo ? (
            <div className="brand-logo-previews">
              <div className="brand-logo-tile" style={{ background: colours.light }}><img src={logo} alt={`${company} logo on a light background`} /></div>
              <div className="brand-logo-tile" style={{ background: colours.dark }}><img src={logo} alt={`${company} logo on a dark background`} /></div>
            </div>
          ) : (
            <p className="muted">No logo yet.</p>
          )}
          <SourceLink href={evidence.logo} label="the logo" />
          <div className="tool-actions">
            <input ref={fileRef} className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} />
            <button className="button" type="button" onClick={() => fileRef.current?.click()} disabled={!live || reading}><Icon name="upload" size={15} />Upload a logo</button>
            {logo ? <a className="button" href={logo} download={`${company.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "logo"}-logo.${fileExt(logo)}`}>Download</a> : null}
            {logo && fileExt(logo) === "svg" ? <button className="button" type="button" onClick={() => void downloadPng()}>Download as PNG</button> : null}
            {logo ? <button className="button" type="button" onClick={() => { setLogo(null); setLogoSource(null); setEvidence((current) => ({ ...current, logo: null })); touch(); }} disabled={!live || reading}>Remove</button> : null}
          </div>
          {logoError ? <p className="form-error" role="alert">{logoError}</p> : null}
          <fieldset className="filter-group">
            <legend>Or make a simple text logo <em>(from your name, colours and heading font)</em></legend>
            <ul className="brand-made-logos">
              {madeLogos.map((made) => (
                <li key={made.key}>
                  <div className="brand-logo-tile" style={{ background: colours.light }}><img src={made.url} alt={`${made.label} logo`} /></div>
                  <button className="button button-small" type="button" onClick={() => { setLogo(made.url); setLogoSource("made"); setEvidence((current) => ({ ...current, logo: null })); touch(); }} disabled={!live || reading}>Use this</button>
                </li>
              ))}
            </ul>
          </fieldset>
        </div>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>Colours</h2><p>Used for video ads, landing pages and your media kit.</p></div></div>
        <div className="tool-body">
          <div className="brand-colours">
            {COLOUR_LABELS.map((item) => (
              <div key={item.key} className="brand-colour">
                <input aria-label={`${item.label} colour`} type="color" value={colours[item.key]} onChange={(event) => {
                  setColours({ ...colours, [item.key]: event.target.value });
                  setEvidence((current) => ({ ...current, colours: { ...current.colours, [item.key]: undefined } }));
                  touch();
                }} disabled={!live || reading} />
                <span><strong>{item.label}</strong> <code>{colours[item.key]}</code><em>{item.hint}</em><SourceLink href={evidence.colours[item.key]} label={`the ${item.label.toLowerCase()} colour`} /></span>
              </div>
            ))}
          </div>
          <div className="brand-sample" style={{ background: colours.primary, color: onMain }}>
            <strong>{company || "Your business"}</strong>
            <span>Text on your main colour</span>
            <span className="brand-sample-dot" style={{ background: colours.accent }} aria-hidden="true" />
          </div>
          {mainContrast < 4.5 ? <p className="form-error" role="alert">Text is hard to read on the main colour ({mainContrast.toFixed(1)}:1). Pick a darker or lighter main colour.</p> : null}
          {textContrast < 4.5 ? <p className="form-error" role="alert">The dark and light colours are too close to read ({textContrast.toFixed(1)}:1).</p> : null}
          <fieldset className="filter-group">
            <legend>Ready-made palettes</legend>
            <div className="toggle-chips">
              {PALETTES.map((palette) => (
                <button key={palette.name} type="button" className="toggle-chip brand-palette" onClick={() => { setColours(palette.colours); setEvidence((current) => ({ ...current, colours: {} })); touch(); }} disabled={!live || reading}>
                  <span className="brand-swatches" aria-hidden="true">{(["primary", "accent", "dark"] as const).map((key) => <span key={key} style={{ background: palette.colours[key] }} />)}</span>
                  {palette.name}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>Fonts</h2><p>The names your designer or website uses.</p></div></div>
        <div className="tool-body">
          <div className="filter-row">
            {(["heading", "body"] as const).map((key) => (
              <div key={key} className="field field-grow">
                <label htmlFor={`brand-font-${key}`}>{key === "heading" ? "Headings" : "Body text"}</label>
                <input id={`brand-font-${key}`} list="brand-fonts" value={fonts[key]} maxLength={40} placeholder="e.g. Inter" onChange={(event) => {
                  setFonts({ ...fonts, [key]: event.target.value });
                  setEvidence((current) => ({ ...current, fonts: { ...current.fonts, [key]: undefined } }));
                  touch();
                }} disabled={!live || reading} />
                <SourceLink href={evidence.fonts[key]} label={`the ${key} font`} />
              </div>
            ))}
            <datalist id="brand-fonts">{FONT_CHOICES.map((font) => <option key={font} value={font} />)}</datalist>
          </div>
          <p className="brand-font-sample"><span style={{ fontFamily: `'${fonts.heading}', sans-serif` }}>{fonts.heading || "Headings"}</span> · <span style={{ fontFamily: `'${fonts.body}', sans-serif` }}>{fonts.body || "Body text"}</span> <em className="muted">(shown in the font if this device has it)</em></p>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div><h2>Tone of voice</h2><p>How everything Merismos writes for you should sound: content, ads, video scripts, landing pages and press releases.</p></div>
        </div>
        <div className="tool-body">
          <div className="tool-actions">
            <ActionButton className="button" onClick={() => void writeVoice()} busy={writingVoice} busyLabel="Writing tone of voice…" disabled={!live || !aiReady}>
              Write it for me
            </ActionButton>
            <span className="muted">{!live ? "Sign in to write your own." : !aiReady ? "Needs your AI key." : "From your website and your customers' words. About 15 seconds, under 1 cent."}</span>
          </div>
          <label className="field"><span>In one sentence</span><input value={summary} maxLength={300} placeholder="e.g. Plain and warm, like a helpful expert talking to a busy owner." onChange={(event) => { setSummary(event.target.value); touch(); }} disabled={!live} /></label>
          <label className="field"><span>Tone words <em>(separated by commas)</em></span><input value={traits} maxLength={300} placeholder="plain, warm, direct" onChange={(event) => { setTraits(event.target.value); touch(); }} disabled={!live} /></label>
          <div className="filter-row">
            <label className="field field-grow"><span>Words it uses <em>(one per line)</em></span><textarea rows={4} value={use} onChange={(event) => { setUse(event.target.value); touch(); }} disabled={!live} /></label>
            <label className="field field-grow"><span>Never <em>(one per line)</em></span><textarea rows={4} value={avoid} onChange={(event) => { setAvoid(event.target.value); touch(); }} disabled={!live} /></label>
          </div>
          <label className="field"><span>Lines that sound right <em>(one per line)</em></span><textarea rows={3} value={examples} onChange={(event) => { setExamples(event.target.value); touch(); }} disabled={!live} /></label>
        </div>
      </section>

      <div className="brand-save card">
        <ActionButton className="button button-primary" onClick={save} busy={saving} busyLabel="Saving…" disabled={!live || !dirty || reading}>Save brand kit</ActionButton>
        <span className="muted" role="status">{!live ? "This is an example. Sign in to set up your own." : dirty ? "Unsaved changes." : savedAt ? "Saved." : "Nothing saved yet."}</span>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </div>
    </div>
  );
}
