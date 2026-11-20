import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { STEPS } from "@/lib/steps";

export const metadata: Metadata = { title: "Help" };

const QUESTIONS = [
  { q: "Will Merismos send anything or spend money without asking me?", a: "No. It reads and suggests. On the Ads screen, a change such as pausing a campaign only happens after you press “Yes, do it”, and every change is recorded." },
  { q: "How do I connect my Facebook ads?", a: "Open Ads and press Connect Facebook. Sign in with the Facebook account that runs your ads and tick your ad account. Facebook asks you to reconnect every couple of months; Merismos tells you when." },
  { q: "Why is Google Ads (or LinkedIn, TikTok, X) not available yet?", a: "Each platform has to approve Merismos for its ads API first. The steps for each one are in docs/07-ads-access-checklist.md. Once approved, they appear on the Ads screen." },
  { q: "What does it cost to use?", a: "Each step shows its cost before you press the button. Most cost between a few cents and 50 cents, paid from your AI account (xAI or Anthropic). The website check and test calculator are free." },
  { q: "What does “Needs your OK” mean?", a: "Merismos found it, but you haven't confirmed it's true yet. Only things you approve are ever used in your marketing." },
  { q: "What does “Example” mean?", a: "Made-up results, so you can see how a screen works. You'll see your own results once your AI key is added." },
  { q: "Something looks wrong. What do I do?", a: "On Your business, press “Not true” next to anything that's wrong. You can also read your website again after you've updated it." },
  { q: "Do I have to do the steps in order?", a: "It works best in order, because each step uses what the earlier ones found. But you can open any step at any time." },
];

export default function HelpPage() {
  return (
    <div className="page research-page">
      <PageHeader icon="help" eyebrow="Help" title="How Merismos works." description="Merismos learns about your business, your customers and your competitors, then helps you market it. You stay in charge: it suggests, you decide." />

      <section className="card">
        <div className="card-header"><div><h2>The six steps</h2><p>Do them once to get set up. After that, the weekly summary keeps you up to date.</p></div></div>
        <ol className="step-list simple">
          {STEPS.map((step) => (
            <li key={step.key}>
              <span className="step-mark" aria-hidden="true">{step.number}</span>
              <div><strong>{step.title}</strong><p>{step.why}</p></div>
              <Link className="button button-small" href={step.key === "business" ? "/knowledge" : step.href}>Open</Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>Common questions</h2></div></div>
        <div className="faq">
          {QUESTIONS.map((item) => (
            <details key={item.q}>
              <summary>{item.q}<Icon name="chevronDown" size={16} /></summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
