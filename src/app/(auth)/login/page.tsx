import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/login-form";
import { Logo } from "@/components/logo";
import { supabaseConfig } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const configured = supabaseConfig() !== null;

  return (
    <main className="auth-page">
      <div className="auth-panel">
        <Logo />
        {configured ? (
          <>
            <div className="auth-copy">
              <h1>Sign in to your workspace</h1>
              <p>Merismos keeps your Business Twin, evidence and decisions in one place. Nothing is sent without your approval.</p>
            </div>
            <LoginForm next={next ?? "/"} initialError={error} />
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
      <aside className="auth-aside" aria-hidden="true">
        <p className="eyebrow">How Merismos works</p>
        <ol>
          <li><span>1</span><div><strong>Read</strong><small>Your website becomes a sourced Business Twin.</small></div></li>
          <li><span>2</span><div><strong>Approve</strong><small>You confirm what&rsquo;s true before anything uses it.</small></div></li>
          <li><span>3</span><div><strong>Measure</strong><small>Experiments run inside the limits you set.</small></div></li>
        </ol>
      </aside>
    </main>
  );
}
