import type { CSSProperties } from "react";
import type { PageBrand } from "@/lib/brand/rules";
import type { LandingVersion, VersionKey } from "@/lib/pages/rules";
import { LandingVisit, LeadForm } from "./landing-public";

export type ShownPage = {
  slug: string;
  name: string;
  business: string;
  versions: LandingVersion[];
  winner: VersionKey | null;
  askCompany: boolean;
  askMessage: boolean;
  privacyUrl: string | null;
  followUps?: boolean;
  live: boolean;
};

/** The landing page itself, as visitors see it. */
export function LandingView({ page, version, preview, source, brand = null }: { page: ShownPage; version: LandingVersion; preview: boolean; source: string; brand?: PageBrand | null }) {
  const style = brand ? ({ "--lp-brand": brand.brand, "--lp-on-brand": brand.onBrand } as CSSProperties) : undefined;
  return (
    <main className={brand ? "lp lp-branded" : "lp"} style={style}>
      {preview ? (
        <p className="lp-preview" role="status">
          Preview of version {version.key.toUpperCase()}{page.live ? "" : ": this page isn't live, so only people in your business can see it"}. Visits here aren&rsquo;t counted.
        </p>
      ) : null}
      <header className="lp-top">{brand?.logo ? <img className="lp-logo" src={brand.logo} alt={page.business} /> : <span className="lp-business">{page.business}</span>}</header>
      <section className="lp-hero">
        <div className="lp-copy">
          <h1>{version.headline}</h1>
          {version.subhead ? <p className="lp-sub">{version.subhead}</p> : null}
          <ul className="lp-points">
            {version.points.map((point) => (
              <li key={point}>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" /></svg>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="lp-form-card">
          <LeadForm
            slug={page.slug}
            version={version.key}
            business={page.business}
            cta={version.cta}
            askCompany={page.askCompany}
            askMessage={page.askMessage}
            source={source}
            preview={preview}
            followUps={page.followUps ?? false}
          />
        </div>
      </section>
      <footer className="lp-foot">
        <span>Your details go to {page.business}{page.privacyUrl ? <>, who explain how they use them in their <a href={page.privacyUrl} rel="noreferrer">privacy policy</a></> : null}.</span>
        <a href="https://merismos.io" className="lp-made">Page by Merismos</a>
      </footer>
      {preview ? null : <LandingVisit slug={page.slug} version={version.key} />}
    </main>
  );
}
