import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icon";
import { BrandMark } from "@/components/logo";
import { PageHeader, StatusPill } from "@/components/primitives";

export const metadata: Metadata = { title: "Product guide" };

const screens: { name: string; href: string; icon: IconName; plain: string; first: string }[] = [
  { name: "Operator", href: "/", icon: "gauge", plain: "Your daily briefing and approval queue.", first: "Start here each day. Read the evidence and approve, hold, or inspect the one decision shown." },
  { name: "Knowledge", href: "/knowledge", icon: "book", plain: "What Merismos believes about your business.", first: "Correct inferred facts and approve the proof agents may use in public messages." },
  { name: "Markets", href: "/markets", icon: "network", plain: "Groups of companies that might buy from you.", first: "Select a market node, read why it fits, and inspect the risks before creating an experiment." },
  { name: "Experiments", href: "/experiments", icon: "flask", plain: "A disciplined record of what you are testing.", first: "Check the hypothesis, success metric, sample rule, and decision date—not only the current number." },
  { name: "Outreach", href: "/outreach", icon: "send", plain: "Campaign sending and real prospect replies.", first: "Watch sender health and budget, then answer only the conversations that require a person." },
  { name: "Measurement", href: "/measurement", icon: "barChart", plain: "What happened and what can honestly be claimed.", first: "Keep delivery, attributed pipeline, and incremental effect separate." },
  { name: "Governance", href: "/governance", icon: "shield", plain: "The limits every agent must obey.", first: "Choose autonomy by task. Use the emergency stop if any external work must halt immediately." },
];

const firstRun = [
  ["Paste your website", "Open New workspace. Merismos creates a preview; nothing is sent."],
  ["Correct the Business Twin", "Approve facts that are right. Leave uncertain statements as inferred or remove them."],
  ["Connect exclusions", "Add customers, open opportunities, partners, competitors, and anyone who must not be contacted."],
  ["Choose one market", "Start narrowly. A focused market creates cleaner evidence than a large mixed list."],
  ["Review the experiment", "Read sample messages, budget, schedule, claims, and the rule that decides success."],
  ["Approve the launch", "Your approval authorizes only the reviewed scope. Later material changes return to review."],
  ["Follow outcomes", "Answer high-intent replies and keep opportunity stages current so Merismos learns from revenue."],
];

export default function GuidePage() {
  return (
    <div className="page guide-page">
      <PageHeader
        eyebrow="Plain-language product guide"
        title="Know what to do—and why it matters."
        description="You do not need to understand AI agents, attribution models, or email infrastructure. This guide translates each part of Merismos into the decision it helps you make."
        actions={<Link href="/onboarding" className="button button-primary"><Icon name="play" size={15} />Start guided setup</Link>}
      />

      <section className="guide-hero">
        <div><StatusPill label="Begin here" tone="accent" /><h2>Your job is to provide truth, boundaries, and judgment.</h2><p>Merismos handles repetitive research and operations. It should never invent your strategy, make unsupported promises, or silently spend beyond the limits you set.</p><div className="guide-hero-actions"><Link className="button button-primary" href="/onboarding">Create the first workspace</Link><a className="button" href="#glossary">Read the glossary</a></div></div>
        <div className="responsibility-map"><div><span className="responsibility-human"><Icon name="user" size={18} /></span><strong>You</strong><small>Truth · limits · approvals</small></div><i><Icon name="arrowRight" size={16} /></i><div><span className="responsibility-agent"><BrandMark className="responsibility-mark" /></span><strong>Merismos</strong><small>Research · operate · measure</small></div><i><Icon name="arrowRight" size={16} /></i><div><span className="responsibility-outcome"><Icon name="target" size={18} /></span><strong>Outcome</strong><small>Evidence · pipeline · learning</small></div></div>
      </section>

      <div className="section-heading"><div><h2>Your first complete journey</h2><p>Follow these in order the first time.</p></div><span className="registry-count">About 30–45 minutes</span></div>
      <section className="first-run-guide card">
        {firstRun.map(([title, body], index) => <div key={title}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{title}</strong><p>{body}</p></div>{index < firstRun.length - 1 ? <i /> : null}</div>)}
      </section>

      <div className="section-heading"><div><h2>Explore every product area</h2><p>Open a screen when you recognize the question it answers.</p></div></div>
      <section className="screen-guide-grid">
        {screens.map((screen) => <Link href={screen.href} className="screen-guide-card" key={screen.name}><span className="screen-guide-icon"><Icon name={screen.icon} size={19} /></span><div><h3>{screen.name}</h3><p>{screen.plain}</p><small><b>First action:</b> {screen.first}</small></div><Icon name="arrowRight" size={15} /></Link>)}
      </section>

      <div className="guide-two-col">
        <section className="card guide-routine"><div className="card-header"><div><h2>A simple daily routine</h2><p>Most days should take less than 15 minutes</p></div><Icon name="clock" size={17} /></div><div><div><span>Morning</span><strong>Open Operator</strong><p>Review the one decision, then open conversations marked “Needs you.”</p></div><div><span>During the day</span><strong>Keep sales outcomes current</strong><p>Move meetings and opportunities in your CRM. Good outcomes teach more than opens or clicks.</p></div><div><span>Weekly</span><strong>Read the evidence review</strong><p>Stop weak experiments, scale only eligible winners, and approve the next hypothesis.</p></div></div></section>
        <section className="card guide-safety"><div className="card-header"><div><h2>When something feels wrong</h2><p>The safest control is always available</p></div><Icon name="shield" size={17} /></div><div><div><Icon name="pause" size={15} /><span><strong>Pause one campaign</strong><p>Stops new sends but keeps the inbox and history intact.</p></span></div><div><Icon name="lock" size={15} /><span><strong>Lower autonomy</strong><p>Move a capability back to Draft or Approve to act.</p></span></div><div><Icon name="shield" size={15} /><span><strong>Emergency stop</strong><p>Blocks every external action across the workspace within one minute.</p></span></div></div></section>
      </div>

      <section className="glossary card" id="glossary">
        <div className="card-header"><div><h2>Glossary without the jargon</h2><p>The words Merismos uses throughout the product</p></div></div>
        <dl>
          <div><dt>Business Twin</dt><dd>The approved digital brief describing what you sell, who it helps, the proof you have, and what agents must never claim.</dd></div>
          <div><dt>Segment</dt><dd>A group of similar companies and decision-makers who share a reason they might need your offer.</dd></div>
          <div><dt>Experiment</dt><dd>A controlled attempt to learn whether one market, message, or experience produces a better business result.</dd></div>
          <div><dt>Qualified reply</dt><dd>A reply that shows relevant interest or moves the sale forward—not an automatic response or polite rejection.</dd></div>
          <div><dt>Attributed pipeline</dt><dd>Opportunity value connected to a Merismos touch. It is useful, but it does not prove Merismos caused all of it.</dd></div>
          <div><dt>Incremental effect</dt><dd>The estimated result that would not have happened without the experiment, normally measured with a valid control or holdout.</dd></div>
          <div><dt>Suppression</dt><dd>A permanent instruction not to contact a person or company, regardless of campaign or agent.</dd></div>
          <div><dt>Guarded autopilot</dt><dd>Permission to act without asking each time, but only inside an approved scope, budget, and safety policy.</dd></div>
        </dl>
      </section>
    </div>
  );
}
