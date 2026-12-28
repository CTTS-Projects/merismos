import type { Metadata } from "next";
import { connection } from "next/server";
import { legalDetails } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of use" };

export default async function TermsPage() {
  await connection();
  const { company, email, complete, updated } = legalDetails();
  return (
    <article>
      {!complete ? <p className="legal-draft">Draft: set COMPANY_LEGAL_NAME and CONTACT_EMAIL to fill in the details below.</p> : null}
      <p className="eyebrow">Last updated {updated}</p>
      <h1>Terms of use</h1>
      <p>These terms cover your use of Merismos, run by {company}. By using Merismos you agree to them. Questions: <a href={`mailto:${email}`}>{email}</a>.</p>

      <h2>What Merismos does</h2>
      <p>Merismos reads information you point it to, produces analysis and suggestions, and, when you approve, makes changes in accounts you connect (for example pausing a campaign or changing its budget). Suggestions are estimates, not guarantees of results.</p>

      <h2>You stay in charge</h2>
      <ul>
        <li>Nothing is changed in your ad accounts, and nothing is sent to anyone, without your approval.</li>
        <li>You&rsquo;re responsible for checking drafts, ads and claims before you use them, and for following the advertising rules of each platform and the law where you advertise.</li>
        <li>Only connect accounts you&rsquo;re allowed to manage.</li>
        <li>If you use Outreach, only add people you&rsquo;re allowed to email, and follow the email laws where they are (for example CAN-SPAM in the US, PECR in the UK and GDPR in the EU). Merismos puts your name, postal address and a way to say no on every email, and stops emailing anyone who asks.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>Don&rsquo;t use Merismos to break the law, to mislead people, to send spam, to collect data you aren&rsquo;t allowed to collect, or to try to access accounts or data that aren&rsquo;t yours.</p>

      <h2>Your content</h2>
      <p>You own what you add to Merismos and the results it produces for you. You give us permission to process it only to provide the service, as described in our <a href="/privacy">privacy policy</a>.</p>

      <h2>Third-party services</h2>
      <p>Merismos connects to services such as Meta, Google, TikTok, X, LinkedIn, Microsoft Advertising, HubSpot, Instantly, Apollo, Cal.com, ElevenLabs, Firecrawl, xAI, Anthropic, Resend, Slack, Microsoft Teams and Google Chat. Their own terms apply to your use of them, and we aren&rsquo;t responsible for their availability or changes they make.</p>

      <h2>Availability and liability</h2>
      <p>We work to keep Merismos running and accurate, but it is provided &ldquo;as is&rdquo;. To the extent the law allows, we aren&rsquo;t liable for indirect losses, such as lost profits or ad spend, arising from your use of it.</p>

      <h2>Ending</h2>
      <p>You can stop using Merismos and ask us to delete your data at any time. We may suspend accounts that break these terms.</p>

      <h2>Changes</h2>
      <p>We may update these terms. We&rsquo;ll change the date above and tell you in the app if the change matters.</p>
    </article>
  );
}
