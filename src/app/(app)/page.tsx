import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { MetricCard, PageHeader, StatusPill } from "@/components/primitives";
import { OperatorConsole } from "@/components/operator-console";
import { conversations, experiments } from "@/lib/demo-data";
import { experimentTone } from "@/lib/tone";

export const metadata: Metadata = { title: "Operator" };

export default function OperatorPage() {
  return (
    <div className="page operator-page">
      <PageHeader
        eyebrow="Workspace briefing"
        title="Good morning."
        description="Merismos has one decision for you. Everything else is operating inside policy."
        actions={
          <>
            <button className="button"><Icon name="bell" size={15} />2 updates</button>
            <Link href="/onboarding" className="button button-primary"><Icon name="plus" size={15} />New workspace</Link>
          </>
        }
      />

      <section className="metric-grid" aria-label="Workspace metrics">
        <MetricCard label="Qualified pipeline" value="$48.6k" change="24.8%" note="vs prior 30 days" icon="trend" />
        <MetricCard label="Qualified replies" value="31" change="8.2%" note="3.4% of contacts" icon="message" />
        <MetricCard label="Held meetings" value="12" change="2 more" note="81% show rate" icon="calendar" />
        <MetricCard label="All-in experiment cost" value="$624" change="11.3%" direction="down" note="$20.12 / qualified reply" icon="dollar" />
      </section>

      <OperatorConsole />

      <div className="operator-bottom-grid">
        <section className="card">
          <div className="card-header">
            <div><h2>Experiments in motion</h2><p>Measured against declared decision rules</p></div>
            <Link href="/experiments" className="text-link">View all <Icon name="arrowRight" size={14} /></Link>
          </div>
          <div className="experiment-mini-list">
            {experiments.slice(0, 3).map((experiment) => (
              <Link href="/experiments" className="experiment-mini" key={experiment.id}>
                <div className="experiment-mini-mark"><span style={{ height: `${Math.max(experiment.progress, 18)}%` }} /></div>
                <div className="experiment-mini-copy">
                  <strong>{experiment.name}</strong>
                  <span>{experiment.segment} · {experiment.channel}</span>
                </div>
                <div className="experiment-mini-result">
                  <StatusPill label={experiment.status} tone={experimentTone(experiment.status)} pulse={experiment.status === "running"} />
                  <small>{experiment.result}</small>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div><h2>Conversations with signal</h2><p>Replies ranked by commercial intent</p></div>
            <Link href="/outreach" className="text-link">Open inbox <Icon name="arrowRight" size={14} /></Link>
          </div>
          <div className="conversation-mini-list">
            {conversations.map((conversation) => (
              <Link href="/outreach" className="conversation-mini" key={conversation.id}>
                <span className="person-glyph">{conversation.person.split(" ").map((part) => part[0]).join("")}</span>
                <span className="conversation-mini-copy">
                  <strong>{conversation.person}<small>{conversation.company}</small></strong>
                  <span>“{conversation.preview}”</span>
                </span>
                {conversation.needsHuman ? <span className="human-flag"><Icon name="user" size={13} />Needs you</span> : <Icon name="chevronRight" size={16} />}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
