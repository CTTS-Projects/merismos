import type { Metadata } from "next";
import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { JoinButton } from "@/components/join-button";
import { LoginForm } from "@/components/login-form";
import { BrandMark, Logo } from "@/components/logo";
import { hashInviteToken, isInviteToken, roleWords } from "@/lib/business-invites";
import { getViewer } from "@/lib/data/viewer";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Join a business" };

type Preview = { business: string; email: string; role: string; state: "open" | "used" | "expired" };

/** Where an invite link lands: sign in or create an account with the invited email, then join. */
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const preview = isInviteToken(token) ? await previewInvite(token) : null;
  const viewer = await getViewer();
  const here = isInviteToken(token) ? `/join?token=${encodeURIComponent(token)}` : "/join";

  let body: React.ReactNode;
  if (!preview || preview.state !== "open") {
    body = (
      <div className="auth-copy">
        <h1>{preview?.state === "used" ? "This invite was already used" : "This invite link doesn't work"}</h1>
        <p>
          {preview?.state === "used"
            ? `It was used to join ${preview.business}. If that was you, sign in to open it.`
            : "It has expired, was cancelled, or isn't complete. Ask whoever invited you to send a new one."}
        </p>
        <Link className="button button-primary" href="/login">Sign in</Link>
      </div>
    );
  } else if (viewer.mode === "live") {
    const sameEmail = viewer.user.email.trim().toLowerCase() === preview.email;
    body = (
      <div className="auth-copy">
        <h1>Join {preview.business}</h1>
        {sameEmail ? (
          <>
            <p>You were invited as {roleWords(preview.role)}. Join to see its facts, ads, outreach and agent, and to get its emails.</p>
            <JoinButton token={token!} business={preview.business} />
          </>
        ) : (
          <>
            <p>This invite is for <strong>{preview.email}</strong>, but you&rsquo;re signed in as <strong>{viewer.user.email}</strong>. Sign out, then sign in or create an account with {preview.email}.</p>
            <form action={signOut}>
              <input type="hidden" name="next" value={here} />
              <button className="button button-primary" type="submit">Sign out and continue</button>
            </form>
          </>
        )}
      </div>
    );
  } else {
    body = (
      <>
        <div className="auth-copy">
          <h1>Join {preview.business} on Merismos</h1>
          <p>You were invited as {roleWords(preview.role)}, with <strong>{preview.email}</strong>. Sign in with that email, or create an account with it if you don&rsquo;t have one.</p>
        </div>
        <LoginForm next={here} invite={token} defaultEmail={preview.email} startMode="signup" />
      </>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-panel">
        <Logo />
        {body}
      </div>
      <aside className="auth-aside brand-banner" aria-hidden="true">
        <BrandMark className="banner-mark" />
        <p className="eyebrow">How Merismos works</p>
        <ol>
          <li><span>1</span><div><strong>Learn</strong><small>Merismos reads the business&rsquo;s website and writes a short profile.</small></div></li>
          <li><span>2</span><div><strong>Approve</strong><small>Only facts the business approves are ever used.</small></div></li>
          <li><span>3</span><div><strong>Grow</strong><small>Clear suggestions for ads and marketing, each waiting for a yes.</small></div></li>
        </ol>
      </aside>
    </main>
  );
}

async function previewInvite(token: string): Promise<Preview | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("invite_preview", { p_token_hash: hashInviteToken(token) });
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : null) as Preview | null;
  return row ?? null;
}
