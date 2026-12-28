import type { Metadata } from "next";
import Link from "next/link";
import { confirmEmailLink } from "@/app/actions/auth";
import { BrandMark, Logo } from "@/components/logo";
import { Icon } from "@/components/icon";
import { PendingButton } from "@/components/pending-button";
import { isLinkType, type LinkType } from "@/lib/auth-email/content";

export const metadata: Metadata = { title: "Confirm", robots: { index: false } };

const COPY: Record<LinkType, { title: string; line: string; button: string }> = {
  signup: { title: "Confirm your email", line: "One click and your account is ready.", button: "Confirm email" },
  email: { title: "Confirm your email", line: "One click and you're in.", button: "Confirm email" },
  magiclink: { title: "Sign in to Merismos", line: "One click and you're in.", button: "Sign in" },
  invite: { title: "Accept your invite", line: "One click to accept and open Merismos.", button: "Accept invite" },
  recovery: { title: "Choose a new password", line: "Continue to set a new password for your account.", button: "Continue" },
  email_change: { title: "Confirm your new email", line: "One click to finish changing your email address.", button: "Confirm" },
};

/**
 * Where the links in our sign-in emails land. It asks for one click rather
 * than confirming on arrival, because some email providers open links to scan
 * them, which would use up the one-time link first.
 */
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string; next?: string }> }) {
  const { token_hash: tokenHash, type, next } = await searchParams;
  const ready = Boolean(tokenHash) && isLinkType(type);
  const copy = ready ? COPY[type as LinkType] : null;

  return (
    <main className="auth-page">
      <div className="auth-panel">
        <Logo />
        {copy ? (
          <form className="auth-form" action={confirmEmailLink}>
            <div className="auth-copy">
              <h1>{copy.title}</h1>
              <p>{copy.line}</p>
            </div>
            <input type="hidden" name="token_hash" value={tokenHash} />
            <input type="hidden" name="type" value={type} />
            <input type="hidden" name="next" value={next ?? "/"} />
            <PendingButton className="button button-primary auth-submit" pendingLabel="Confirming…">{copy.button}<Icon name="arrowRight" size={16} /></PendingButton>
          </form>
        ) : (
          <div className="auth-copy">
            <h1>This link isn&rsquo;t complete</h1>
            <p>Open the button in the email again, or sign in and ask for a new link.</p>
            <Link className="button button-primary" href="/login">Sign in</Link>
          </div>
        )}
      </div>
      <aside className="auth-aside brand-banner" aria-hidden="true">
        <BrandMark className="banner-mark" />
      </aside>
    </main>
  );
}
