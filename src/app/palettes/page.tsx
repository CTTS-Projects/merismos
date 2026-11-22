import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandMark } from "@/components/logo";
import { PALETTES } from "@/lib/palettes";
import { UsePalette } from "./use-palette";
import "./palettes.css";

export const metadata: Metadata = { title: "Pick a colour", robots: { index: false } };

/** Temporary, development only: the colour options side by side. */
export default function PalettesPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <main className="pal">
      <header className="pal-head">
        <h1>Pick a colour</h1>
        <p>Each is named after a pigment that was once rarer than gold. Press &ldquo;Try it everywhere&rdquo; to see one on the whole site, then tell me which.</p>
      </header>
      <div className="pal-grid">
        {PALETTES.map((palette) => (
          <section key={palette.key} className="pal-card" data-palette={palette.key === "cobalt" ? undefined : palette.key}>
            <div className="pal-hero">
              <span className="pal-logo"><BrandMark className="pal-mark" />merismos</span>
              <h2>Know your next <em>marketing move.</em></h2>
              <span className="pal-button">Get early access</span>
            </div>
            <div className="pal-app">
              <div className="pal-side">
                <BrandMark className="pal-side-mark" />
                <i /><i className="is-on" /><i /><i />
              </div>
              <div className="pal-main">
                <div className="pal-banner">
                  <small>Next step</small>
                  <b>Check what customers say</b>
                </div>
                <div className="pal-row"><span>Pause &ldquo;Summer promo&rdquo;</span><span className="pal-pill">Yes, do it</span></div>
                <div className="pal-row"><span>Your business</span><span className="pal-done">Done</span></div>
              </div>
            </div>
            <div className="pal-info">
              <div className="pal-swatches" aria-hidden="true">
                <i style={{ background: palette.accent }} />
                <i style={{ background: palette.ink }} />
                <i style={{ background: palette.canvas }} />
              </div>
              <h3>{palette.name}</h3>
              <p>{palette.story}</p>
              <p className="pal-feel">{palette.feel}</p>
              <UsePalette palette={palette.key} />
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
