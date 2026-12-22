import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BrandMark, Logo } from "@/components/logo";
import { NewPasswordForm } from "@/components/new-password-form";
import { getViewer } from "@/lib/data/viewer";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

/** After a reset link: the person is signed in and picks a new password. */
export default async function ResetPasswordPage() {
  const viewer = await getViewer();
  if (viewer.mode !== "live") redirect("/login");

  return (
    <main className="auth-page">
      <div className="auth-panel">
        <Logo />
        <div className="auth-copy">
          <h1>Choose a new password</h1>
          <p>For {viewer.user.email}. You&rsquo;ll use it next time you sign in.</p>
        </div>
        <NewPasswordForm />
      </div>
      <aside className="auth-aside brand-banner" aria-hidden="true">
        <BrandMark className="banner-mark" />
      </aside>
    </main>
  );
}
