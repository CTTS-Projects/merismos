import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/login-form";
import { BrandMark, Logo } from "@/components/logo";
import { supabaseConfig } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; mode?: string }> }) {
  const { next, error, mode } = await searchParams;
  const configured = supabaseConfig() !== null;

  return (
    <main className="auth-page">
      <div className="auth-panel">
        <Logo />
        {configured ? (
          <>
            <div className="auth-copy">
              <h1>Sign in to your workspace</h1>
              <p>Your marketing, in one calm place: what you sell, what customers say, how your ads are doing, and what to do next. Nothing changes without your OK.</p>
            </div>
            <LoginForm next={next ?? "/"} initialError={error} startMode={mode === "signup" || mode === "reset" ? mode : "signin"} />
          </>
        ) : (
          <div className="auth-copy">
            <h1>Sign-in isn&rsquo;t set up yet</h1>
            <p>
              Add your Supabase URL and publishable key to <code>.env.local</code> (or connect Supabase in Vercel), then restart the app.
              Until then, Merismos runs on sample data.
            </p>
            <Link className="button button-primary" href="/">Continue with sample data</Link>
          </div>
        )}
      </div>
      <aside className="auth-aside brand-banner" aria-hidden="true">
        <BrandMark className="banner-mark" />
        <p className="eyebrow">How Merismos works</p>
        <ol>
          <li><span>1</span><div><strong>Learn</strong><small>We read your website, or a few answers from you, and write a short profile of your business.</small></div></li>
          <li><span>2</span><div><strong>Approve</strong><small>You confirm what&rsquo;s true before anything uses it.</small></div></li>
          <li><span>3</span><div><strong>Grow</strong><small>Clear suggestions for your ads and marketing, each waiting for your yes.</small></div></li>
        </ol>
      </aside>
    </main>
  );
}
