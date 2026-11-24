import type { Metadata } from "next";
import { connection } from "next/server";
import { legalDetails } from "@/lib/legal";

export const metadata: Metadata = { title: "Delete your data" };

export default async function DataDeletionPage() {
  await connection();
  const { email, complete, updated } = legalDetails();
  return (
    <article>
      {!complete ? <p className="legal-draft">Draft: set COMPANY_LEGAL_NAME and CONTACT_EMAIL to fill in the details below.</p> : null}
      <p className="eyebrow">Last updated {updated}</p>
      <h1>How to delete your data</h1>

      <h2>Remove your Facebook connection</h2>
      <ol>
        <li>In Merismos, open <strong>Ads</strong> and press <strong>Disconnect</strong>. We delete the stored Facebook access straight away.</li>
        <li>Or, in Facebook: Settings &amp; privacy → Settings → Business integrations, find Merismos and press <strong>Remove</strong>. In Meta Business Suite: Business settings → Integrations → Connected apps.</li>
      </ol>

      <h2>Remove your Google Ads connection</h2>
      <ol>
        <li>In Merismos, open <strong>Ads</strong>, choose the <strong>Google Ads</strong> tab and press <strong>Disconnect</strong>. We delete the stored Google access straight away.</li>
        <li>Or, in your Google Account: Security → Your connections to third-party apps and services, find Merismos and remove its access.</li>
      </ol>

      <h2>Remove your TikTok or X connection</h2>
      <ol>
        <li>In Merismos, open <strong>Ads</strong>, choose the <strong>TikTok</strong> or <strong>X</strong> tab and press <strong>Disconnect</strong>. We delete the stored access straight away.</li>
        <li>Or, in X: Settings and privacy → Security and account access → Apps and sessions → Connected apps, find Merismos and revoke access.</li>
      </ol>

      <h2>Delete everything</h2>
      <p>Email <a href={`mailto:${email}?subject=Delete%20my%20Merismos%20data`}>{email}</a> from the address you sign in with and ask us to delete your account. We delete your workspace, its research, drafts, connections and audit history within 30 days and confirm by email.</p>
    </article>
  );
}
