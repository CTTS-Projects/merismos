import Link from "next/link";
import { BrandMark } from "@/components/logo";
import { Hero } from "./hero";
import { LandingMotion } from "./landing-motion";

type Props = { signupOpen: boolean; company: string | null; contactEmail: string | null };

/** merismos.io: one screen. The logo, what Merismos does, and a way in. */
export function Landing({ signupOpen, company, contactEmail }: Props) {
  return (
    <LandingMotion>
      <div className="lp">
        <header className="lp-nav lp-wrap">
          <Link href="/" className="lp-logo" aria-label="Merismos home">
            <BrandMark className="lp-logo-mark" />
            <span>merismos</span>
          </Link>
          <Link href="/login" className="lp-signin">Sign in</Link>
        </header>

        <main className="lp-main">
          <Hero signupOpen={signupOpen} />
        </main>

        {/* Google and Meta check that the home page links to the privacy policy. */}
        <footer className="lp-foot lp-wrap">
          <span>© {new Date().getFullYear()} {company ?? "Merismos"}</span>
          <nav aria-label="Legal">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            {contactEmail ? <a href={`mailto:${contactEmail}`}>Contact</a> : null}
          </nav>
        </footer>
      </div>
    </LandingMotion>
  );
}
