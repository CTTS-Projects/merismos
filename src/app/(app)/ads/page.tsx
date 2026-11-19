import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { PageHeader, StatusPill } from "@/components/primitives";
import { adPlatformStatus, type AdPlatform } from "@/lib/env";

export const metadata: Metadata = { title: "Ads" };

const PLATFORMS: { id: AdPlatform; name: string; good: string }[] = [
  { id: "google", name: "Google Ads", good: "Reaching people who are searching for what you sell" },
  { id: "meta", name: "Facebook and Instagram", good: "Reaching lots of people cheaply, and showing ads again to past visitors" },
  { id: "linkedin", name: "LinkedIn", good: "Reaching people by job title and company" },
  { id: "tiktok", name: "TikTok", good: "Short videos, especially for consumer products" },
  { id: "x", name: "X", good: "Conversations about news, tech and finance" },
  { id: "microsoft", name: "Microsoft (Bing)", good: "Extra search traffic, often cheaper than Google" },
];

const WILL_DO = [
  { title: "Show all your ads in one place", body: "Spend, leads and real customers from every platform, side by side." },
  { title: "Check your ads every day", body: "Spot money wasted on ads that never bring customers, and ads people have stopped clicking." },
  { title: "Suggest changes, and wait for your OK", body: "Pause a wasteful ad, move budget to a winner, write fresh versions. Nothing changes until you approve it." },
];

export default function AdsPage() {
  const status = adPlatformStatus();
  return (
    <div className="page research-page">
      <PageHeader eyebrow="Coming soon" title="Ads." description="Soon Merismos will look after your ads on every major platform, and always ask before changing anything." />

      <section className="card">
        <div className="card-header"><div><h2>What it will do</h2></div></div>
        <ol className="step-list simple">
          {WILL_DO.map((item, index) => (
            <li key={item.title}>
              <span className="step-mark" aria-hidden="true">{index + 1}</span>
              <div><strong>{item.title}</strong><p>{item.body}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>Platforms</h2><p>&ldquo;Ready&rdquo; means its keys are in your settings. Your accounts connect here once each platform approves Merismos.</p></div></div>
        <ul className="fact-rows">
          {PLATFORMS.map((platform) => (
            <li key={platform.id} className="fact-row">
              <div><strong>{platform.name}</strong><small>Good for: {platform.good}</small></div>
              <StatusPill label={status[platform.id] ? "Ready" : "Not set up"} tone={status[platform.id] ? "accent" : "neutral"} />
            </li>
          ))}
        </ul>
        <p className="card-note"><Icon name="book" size={13} /> How to set each one up: <code>docs/07-ads-access-checklist.md</code></p>
      </section>
    </div>
  );
}
