import type { CSSProperties } from "react";
import type { BrandColours } from "@/lib/brand/rules";
import type { MediaKitContent } from "@/lib/publicity/rules";

export type ShownMediaKit = { slug: string; business: string; content: MediaKitContent; logo: string | null; colours: Partial<BrandColours>; brand: string; onBrand: string; published: boolean };

const fileExt = (logo: string) => (/^data:image\/svg/.test(logo) ? "svg" : /^data:image\/jpeg/.test(logo) ? "jpg" : /^data:image\/webp/.test(logo) ? "webp" : "png");
const COLOUR_NAMES: [keyof BrandColours, string][] = [["primary", "Main"], ["accent", "Second"], ["dark", "Dark"], ["light", "Light"]];

/** A business's media kit, as journalists see it at merismos.io/m/<slug>. */
export function MediaKitView({ kit }: { kit: ShownMediaKit }) {
  const { content } = kit;
  const style = { "--lp-brand": kit.brand, "--lp-on-brand": kit.onBrand } as CSSProperties;
  return (
    <main className="lp lp-branded mk" style={style}>
      {!kit.published ? <p className="lp-preview" role="status">Preview: this media kit isn&rsquo;t published, so only people in your business can see it.</p> : null}
      <header className="lp-top">{kit.logo ? <img className="lp-logo" src={kit.logo} alt={kit.business} /> : <span className="lp-business">{kit.business}</span>}</header>
      <div className="mk-body">
        <section className="mk-intro">
          <p className="mk-label">Media kit</p>
          <h1>{kit.business}</h1>
          {content.oneLiner ? <p className="lp-sub">{content.oneLiner}</p> : null}
        </section>

        {content.about ? <section className="mk-section"><h2>About</h2><p className="mk-text">{content.about}</p></section> : null}

        {content.facts.length ? (
          <section className="mk-section"><h2>Key facts</h2><ul className="mk-facts">{content.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul></section>
        ) : null}

        {content.founder.name ? (
          <section className="mk-section">
            <h2>Founder</h2>
            <p><strong>{content.founder.name}</strong>{content.founder.role ? `, ${content.founder.role}` : ""}</p>
            {content.founder.bio ? <p className="mk-text">{content.founder.bio}</p> : null}
          </section>
        ) : null}

        {content.release ? (
          <section className="mk-section">
            <h2>Latest news</h2>
            <h3>{content.release.headline}</h3>
            <p className="mk-text">{content.release.text}</p>
          </section>
        ) : null}

        {kit.logo || Object.keys(kit.colours).length ? (
          <section className="mk-section">
            <h2>Logo and colours</h2>
            {kit.logo ? (
              <div className="mk-logo-row">
                <div className="mk-logo-tile"><img src={kit.logo} alt={`${kit.business} logo`} /></div>
                <a className="lp-button mk-download" href={kit.logo} download={`${kit.slug}-logo.${fileExt(kit.logo)}`}>Download the logo</a>
              </div>
            ) : null}
            <ul className="mk-colours">
              {COLOUR_NAMES.filter(([key]) => kit.colours[key]).map(([key, name]) => (
                <li key={key}><span className="mk-swatch" style={{ background: kit.colours[key] }} aria-hidden="true" />{name} <code>{kit.colours[key]}</code></li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mk-section">
          <h2>Press contact</h2>
          {content.contact.email ? <p>{content.contact.name ? `${content.contact.name}: ` : ""}<a href={`mailto:${content.contact.email}`}>{content.contact.email}</a></p> : <p>No contact email yet.</p>}
          {content.links.length ? <ul className="mk-links">{content.links.map((link) => <li key={link.url}><a href={link.url} rel="noopener noreferrer">{link.label}</a></li>)}</ul> : null}
        </section>
      </div>
    </main>
  );
}
