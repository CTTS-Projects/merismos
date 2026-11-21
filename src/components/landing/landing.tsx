import Link from "next/link";
import { BadgeCheck, Hand, Lock, MessageSquareText } from "lucide-react";
import { BrandMark } from "@/components/logo";
import { AccessForm } from "./access-form";
import { Hero } from "./hero";
import { LandingMotion } from "./landing-motion";
import { Reveal } from "./reveal";
import { SiteNav } from "./site-nav";
import { Statement } from "./statement";
import { Story } from "./story";

type Props = { signupOpen: boolean; company: string | null; contactEmail: string | null };

const PRINCIPLES = [
  { icon: BadgeCheck, title: "Every fact has a source.", body: "Each claim comes with the quote and the page it came from. If Merismos can't find proof, it says so instead of guessing." },
  { icon: Hand, title: "Nothing changes without you.", body: "Merismos suggests, you decide. Budgets never move by more than half at a time, and every change is written down." },
  { icon: MessageSquareText, title: "Plain words, one next step.", body: "No jargon and no wall of charts. Just what happened, what it cost and what to do about it." },
  { icon: Lock, title: "Your data stays yours.", body: "Connections are encrypted, nothing is sold, and your data is never used to train AI models." },
];

const PLATFORMS: { name: string; live: boolean }[] = [
  { name: "Facebook ads", live: true },
  { name: "Instagram ads", live: true },
  { name: "HubSpot", live: true },
  { name: "Email", live: true },
  { name: "Slack", live: true },
  { name: "Microsoft Teams", live: true },
  { name: "Google Chat", live: true },
  { name: "Google Ads", live: false },
  { name: "LinkedIn Ads", live: false },
  { name: "TikTok Ads", live: false },
  { name: "X Ads", live: false },
  { name: "Microsoft Ads", live: false },
];

export function Landing({ signupOpen, company, contactEmail }: Props) {
  const year = new Date().getFullYear();
  return (
    <LandingMotion>
      <div className="lp">
        <a className="lp-skip" href="#main">Skip to content</a>
        <SiteNav signupOpen={signupOpen} />
        <main id="main">
          <Hero signupOpen={signupOpen} />
          <Statement />
          <Story />

          <section id="principles" className="lp-section lp-principles">
            <div className="lp-wrap">
              <Reveal className="lp-section-head">
                <p className="lp-kicker">Built to be trusted</p>
                <h2>Your money. Your call.</h2>
                <p>Marketing tools love to act on their own. Merismos is built the other way round.</p>
              </Reveal>
              <div className="lp-principle-grid">
                {PRINCIPLES.map(({ icon: Icon, title, body }, index) => (
                  <Reveal key={title} className="lp-principle" delay={index * 0.08}>
                    <span className="lp-tile"><Icon size={22} strokeWidth={1.8} /></span>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          <section id="platforms" className="lp-section lp-platforms">
            <div className="lp-wrap">
              <Reveal className="lp-section-head">
                <p className="lp-kicker">Connections</p>
                <h2>Works with what you already use.</h2>
                <p>Connect in a click and sign in with the platform. Nobody needs a developer account.</p>
              </Reveal>
              <Reveal className="lp-platform-grid" delay={0.05}>
                {PLATFORMS.map((platform) => (
                  <div key={platform.name} className={`lp-platform${platform.live ? " is-live" : ""}`}>
                    <span>{platform.name}</span>
                    <small>{platform.live ? "Live" : "Coming next"}</small>
                  </div>
                ))}
              </Reveal>
            </div>
          </section>

          <section id="access" className="lp-cta">
            <div className="lp-wrap lp-cta-grid">
              <Reveal className="lp-cta-copy">
                <p className="lp-kicker">Early access</p>
                <h2>See your next move.</h2>
                <p>
                  {signupOpen
                    ? "Create an account, paste your website and get your first plain-words summary in a few minutes."
                    : "We're opening Merismos to a few businesses at a time. Leave your email and we'll get you set up."}
                </p>
                <ul className="lp-cta-points">
                  <li>Starts from your own website</li>
                  <li>Connects to Facebook and Instagram ads</li>
                  <li>One short summary every Monday</li>
                </ul>
              </Reveal>
              <Reveal className="lp-cta-card" delay={0.1}>
                {signupOpen ? (
                  <div className="lp-cta-open">
                    <h3>Start with your website</h3>
                    <p>It takes about two minutes to set up.</p>
                    <Link className="lp-button lp-button-primary" href="/login">Create your account</Link>
                    <p className="lp-form-note">Already have one? <Link href="/login">Sign in</Link></p>
                  </div>
                ) : (
                  <AccessForm contactEmail={contactEmail} />
                )}
              </Reveal>
            </div>
          </section>
        </main>

        <footer className="lp-footer">
          <div className="lp-wrap lp-footer-grid">
            <div className="lp-footer-brand">
              <Link href="/" className="lp-footer-logo" aria-label="Merismos home"><BrandMark className="lp-footer-mark" /><span>merismos</span></Link>
              <p>Grow on evidence, not guesswork.</p>
            </div>
            <nav aria-label="Product" className="lp-footer-col">
              <h4>Product</h4>
              <a href="#how">How it works</a>
              <a href="#principles">Principles</a>
              <a href="#platforms">Connections</a>
            </nav>
            <nav aria-label="Company" className="lp-footer-col">
              <h4>Company</h4>
              {contactEmail ? <a href={`mailto:${contactEmail}`}>Contact</a> : null}
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
              <Link href="/data-deletion">Delete your data</Link>
            </nav>
            <nav aria-label="Account" className="lp-footer-col">
              <h4>Account</h4>
              <Link href="/login">Sign in</Link>
              <a href="#access">{signupOpen ? "Create an account" : "Get early access"}</a>
            </nav>
          </div>
          <div className="lp-wrap lp-footer-base">
            <span>© {year} {company ?? "Merismos"}</span>
            <span>merismos.io</span>
          </div>
        </footer>
      </div>
    </LandingMotion>
  );
}
