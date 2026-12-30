import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { STEPS } from "@/lib/steps";
import businessFactsImage from "./business-facts.webp";

export const metadata: Metadata = { title: "Help" };

const QUESTIONS: { q: string; a: string; link?: { href: string; label: string } }[] = [
  { q: "I don't have a website. Can I still use Merismos?", a: "Yes. On step 1, press “Answer a few questions”. You say what you sell, who buys it and why, in four short steps, and Merismos writes your profile from your answers. Every fact it uses is checked against what you typed. The website check is skipped until you have a site.", link: { href: "/onboarding?start=questions", label: "Answer the questions" } },
  { q: "Will Merismos send anything or spend money without asking me?", a: "No. It reads and suggests. On the Ads screen, a change such as pausing a campaign only happens after you press “Yes, do it”. Outreach only sends after you press “Yes, start sending”. Every change is recorded." },
  { q: "How do I connect my Facebook and Instagram ads?", a: "Open Ads and press Connect Facebook. Sign in with the Facebook account that runs your ads and tick your ad account. Instagram ads run from the same ad account, so they're included, and the Ads screen shows how much went to each. Facebook asks you to reconnect every couple of months; Merismos tells you when." },
  { q: "How do I connect Google Ads?", a: "Open Ads and press Connect on the Google Ads box at the top. Sign in with the Google login you use at ads.google.com and pick the ad account. Accounts under a manager account show up too." },
  { q: "What does Content do?", a: "It searches the web and X for posts your buyers are engaging with right now and what your competitors are posting. Then it writes one piece made for your product that rides the strongest of those, plus a week of posts around it. It only states facts you've approved.", link: { href: "/content", label: "Open Content" } },
  { q: "How does Outreach work?", a: "Connect your own Instantly account, so emails go out from your own mailboxes. Find people with your own Apollo account, or paste your own list. Merismos writes three short emails from your approved facts, checks everything (a ready mailbox, your name and postal address, a way to say no) and only starts when you press “Yes, start sending”. Replies are sorted for you with suggested answers, and anyone who asks to stop is never emailed again.", link: { href: "/outreach", label: "Open Outreach" } },
  { q: "Do I need Instantly and Apollo?", a: "Instantly, yes: it sends from your mailboxes, warms them up and handles bounces and unsubscribe headers. Apollo is optional: it finds people and their work emails, at about one Apollo credit per email. You pay for both on your own plans." },
  { q: "How are the ad decisions made?", a: "Each campaign is compared with your own averages over the last 30 days: what it spent, what it brought in, what each result cost and how many people clicked. Campaigns spending with no results are marked Pause; tired or ignored ads are marked Revise, with new versions one click away; your cheapest results are marked Give it more. Nothing changes until you press Yes." },
  { q: "What is the Best-seller plan?", a: "A plan to make yours the product buyers pick: your promise, who to sell to first, proof to show, offer and price ideas to test, where to sell and three things to do this week. It's written from everything Merismos knows, and gets sharper as you finish more steps.", link: { href: "/best-seller", label: "Open the plan" } },
  { q: "How do I connect TikTok or X?", a: "Open Ads and press Connect on the TikTok or X box at the top. Sign in with the login that runs those ads and pick the ad account." },
  { q: "Why are LinkedIn and Microsoft not available yet?", a: "Each platform has to approve Merismos for its ads API first. Once approved, they appear on the Ads screen." },
  { q: "What does it cost to use?", a: "Each step shows its cost before you press the button. Most cost between a few cents and 50 cents, paid from your AI account (xAI or Anthropic). The website check and test calculator are free." },
  { q: "What does “Needs your OK” mean?", a: "Merismos found it, but you haven't confirmed it's true yet. Only things you approve are ever used in your marketing." },
  { q: "What does “Example” mean?", a: "Made-up results, so you can see how a screen works. You'll see your own results once your AI key is added." },
  { q: "Something looks wrong. What do I do?", a: "On Your business, press “Not true” next to anything that's wrong. You can also read your website again after you've updated it." },
  { q: "How do I put AI search fixes on my website?", a: "Under Page fixes for AI search, open “How to make this update” for the page you want to edit. Copy or download the update prompt to send to whoever edits your site. Once they publish it, return to the same card and press “Check published page” to see which wording and markup Merismos found.", link: { href: "/visibility#page-fixes", label: "Open page fixes" } },
  { q: "Do I have to do the steps in order?", a: "It works best in order, because each step uses what the earlier ones found. But you can open any step at any time." },
  { q: "Is my A/B test big enough?", a: "Before you test two versions of a page or an ad, the test calculator tells you how many visitors you need for a real answer.", link: { href: "/planner", label: "Open the test calculator" } },
];

export default function HelpPage() {
  return (
    <div className="page research-page">
      <PageHeader title="Help" icon="help" />

      <section className="card guide-facts" id="find-business-facts" aria-labelledby="guide-facts-heading">
        <div className="guide-facts-copy">
          <h2 id="guide-facts-heading">Find and review business facts</h2>
          <p><strong>Your business → Business profile</strong></p>
          <p>Use <strong>True</strong> to approve a fact, or <strong>Not true</strong> to reject it.</p>
          <Link className="button" href="/knowledge#facts">Open business facts <Icon name="arrowRight" size={16} /></Link>
        </div>
        <figure>
          <Image
            src={businessFactsImage}
            alt="The Business Profile facts panel lists each claim, its source, and whether it is approved or needs review."
            sizes="(max-width: 760px) calc(100vw - 64px), (max-width: 1100px) 48vw, 620px"
          />
          <figcaption>Business profile with example data</figcaption>
        </figure>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>The six steps</h2><p>Do them once. After that, the weekly summary keeps you up to date.</p></div></div>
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
              <p>{item.a}{item.link ? <> <Link href={item.link.href}>{item.link.label}</Link></> : null}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
