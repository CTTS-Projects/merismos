"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/logo";

export function SiteNav({ signupOpen }: { signupOpen: boolean }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 12);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header className={`lp-nav${scrolled ? " is-scrolled" : ""}`}>
      <div className="lp-wrap lp-nav-row">
        <Link href="/" className="lp-nav-logo" aria-label="Merismos home">
          <BrandMark className="lp-nav-mark" />
          <span>merismos</span>
        </Link>
        <nav aria-label="Main" className="lp-nav-links">
          <a href="#how">How it works</a>
          <a href="#principles">Principles</a>
          <a href="#platforms">Connections</a>
        </nav>
        <div className="lp-nav-actions">
          <Link href="/login" className="lp-nav-signin">Sign in</Link>
          <a href="#access" className="lp-button lp-button-primary lp-button-small">
            {signupOpen ? "Get started" : "Get early access"}
          </a>
        </div>
      </div>
    </header>
  );
}
