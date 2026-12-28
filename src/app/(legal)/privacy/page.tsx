import type { Metadata } from "next";
import { connection } from "next/server";
import { legalDetails } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy policy" };

export default async function PrivacyPage() {
  await connection();
  const { company, email, complete, updated } = legalDetails();
  return (
    <article>
      {!complete ? <p className="legal-draft">Draft: set COMPANY_LEGAL_NAME and CONTACT_EMAIL to fill in the details below.</p> : null}
      <p className="eyebrow">Last updated {updated}</p>
      <h1>Privacy policy</h1>
      <p>Merismos is run by {company} (&ldquo;we&rdquo;). This page explains what we collect when you use Merismos, why, and the choices you have. Questions: <a href={`mailto:${email}`}>{email}</a>.</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> your email address and sign-in details.</li>
        <li><strong>Your business information:</strong> the public pages of the website you ask us to read, and the profile, facts and research we produce from them.</li>
        <li><strong>Files and text you add:</strong> such as customer reviews, call notes or support messages you upload for research.</li>
        <li><strong>Ad account data, if you connect it:</strong> when you connect Facebook and Instagram ads, Google Ads, TikTok ads, X ads, LinkedIn ads or Microsoft Ads, we read your ad accounts, campaigns, budgets and results (spend, clicks, leads or conversions) using the permissions you grant. We only change a campaign when you press &ldquo;Yes&rdquo; on a suggestion.</li>
        <li><strong>Outreach data, if you use it:</strong> the business contacts you choose to email (name, work email, job title and company, from your own list or your own Apollo account), the emails you approve, and the replies to them. Emails are sent from your own mailboxes through your own Instantly account. Once a campaign starts, the contact list is kept in your Instantly account, not by us. If you connect your own Cal.com account, we read the meetings booked by people you emailed, to count them.</li>
        <li><strong>Landing page leads, if you publish landing pages:</strong> the email address a visitor leaves on your page, where they came from (such as the ad they clicked), and the follow-up emails you approve for them. If you turn it on, each new lead is also sent to Meta or TikTok as a &ldquo;Lead&rdquo;, with the email address scrambled (SHA-256 hashed) first.</li>
        <li><strong>Sales and sign-ups your website reports, if you set it up:</strong> passed on to Meta and TikTok so they can tell which ads worked. Email addresses and phone numbers are scrambled (SHA-256 hashed) before they leave, and we keep only the event, its value and what each platform said.</li>
        <li><strong>Search Console data, if you connect it:</strong> whether Google shows your SEO pages in search, with how often they were seen and clicked. Read-only.</li>
        <li><strong>CRM data, if you connect it:</strong> counts of new contacts and won deals from HubSpot, to work out what a customer costs.</li>
        <li><strong>Early-access requests:</strong> the email address and website you leave on merismos.io, used only to reply to you.</li>
        <li><strong>Basic technical data:</strong> logs our hosting provider keeps to run the service securely.</li>
      </ul>

      <h2>How we use it</h2>
      <p>Only to provide Merismos to you: to analyse your business, show your results, suggest changes and write drafts for you to approve. We don&rsquo;t sell your data, we don&rsquo;t use it for advertising, and we don&rsquo;t use your data to train AI models.</p>

      <h2>Who processes it for us</h2>
      <p>We use these providers to run the service. Each only receives what it needs:</p>
      <ul>
        <li>Supabase (database and sign-in) and Vercel (hosting).</li>
        <li>xAI or Anthropic (AI analysis of the material you provide). Requests to xAI are sent with storage turned off.</li>
        <li>Firecrawl (reading public web pages), when enabled.</li>
        <li>Meta, Google, TikTok, X, LinkedIn, Microsoft and HubSpot, only when you connect them, to read the data described above.</li>
        <li>Instantly (sending your outreach emails), Apollo (finding business contacts) and Cal.com (counting booked meetings), only when you connect your own accounts.</li>
        <li>ElevenLabs (reading a video ad&rsquo;s script aloud), only when you ask for a voiceover. It receives the script and nothing else.</li>
        <li>Resend (sending email), for sign-in emails, your weekly summary, landing page follow-ups and replies to early-access requests.</li>
        <li>Slack, Microsoft Teams or Google Chat, only if you choose to send your weekly summary there.</li>
      </ul>

      <h2>Google user data</h2>
      <p>When you connect Google Ads, Merismos uses the Google Ads permission only to show your campaign results on the Ads screen and in your weekly summary, and to make a change you have approved. When you connect Search Console, Merismos uses its read-only permission only to check whether Google shows your SEO pages, and tells you when it doesn&rsquo;t. If you ask Merismos to write new ads for a campaign, that campaign&rsquo;s name and a one-line note on how it is doing are sent to our AI provider (xAI or Anthropic) to write them. Merismos&rsquo;s use and transfer of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements. We don&rsquo;t sell this data, use it for advertising or use it to train AI models, and nobody reads it unless you ask us to, it&rsquo;s needed to keep the service secure, or the law requires it.</p>

      <h2>How we protect it</h2>
      <p>Access to your workspace is limited to its members by the database itself. Connection tokens for Facebook and other platforms are encrypted before they are stored. All traffic is encrypted in transit.</p>

      <h2>How long we keep it</h2>
      <p>For as long as your account is open. When you disconnect a platform, we delete its stored access token straight away. When you ask us to delete your account, we delete your workspace and everything in it within 30 days.</p>

      <h2>Your choices</h2>
      <ul>
        <li>Disconnect any ad platform at any time from the Ads screen, Instantly, Apollo or Cal.com from the Outreach screen, and Search Console from your SEO pages. You can also remove Merismos in your Facebook settings under Business Integrations, in your Google Account under Third-party apps and services, in TikTok for Business, in your X settings under Connected apps, in LinkedIn under Data privacy → Permitted services, or in your Microsoft account under Apps and services that can access your data.</li>
        <li>Ask for a copy of your data, a correction, or deletion by emailing <a href={`mailto:${email}`}>{email}</a>. See <a href="/data-deletion">how to delete your data</a>.</li>
      </ul>

      <h2>Changes</h2>
      <p>If we change this policy we&rsquo;ll update the date above, and tell you in the app if the change matters.</p>
    </article>
  );
}
