"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import { conversations } from "@/lib/demo-data";

export function OutreachWorkspace() {
  const [running, setRunning] = useState(true);
  const [autopilot, setAutopilot] = useState(true);
  const [selectedId, setSelectedId] = useState(conversations[0].id);
  const [sent, setSent] = useState(false);
  const reduceMotion = useReducedMotion();
  const selected = conversations.find((item) => item.id === selectedId) ?? conversations[0];

  return (
    <>
      <section className="sending-control card">
        <div className="sending-state">
          <motion.span className={`sending-orb ${running ? "running" : "paused"}`} animate={reduceMotion ? {} : running ? { opacity: [1, 0.68, 1] } : {}} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}><Icon name={running ? "send" : "pause"} size={18} /></motion.span>
          <div><p className="eyebrow">Project send state</p><h2>{running ? "Sending inside policy" : "All campaign sends are paused"}</h2><small>{running ? "Next window 13:30 WAT · 38 eligible messages queued" : "Replies still arrive and suppression updates still apply"}</small></div>
        </div>
        <div className="budget-gauge"><div><span><small>Today</small><strong>$14.80</strong></span><span><small>Daily ceiling</small><strong>$32.00</strong></span></div><span className="budget-track"><i style={{ width: "46%" }} /></span><small>46% of today's maximum · monthly cap $900</small></div>
        <div className="sending-controls"><div><span><strong>Budget autopilot</strong><small>Allocates only between approved campaigns</small></span><button className={`switch ${autopilot ? "on" : ""}`} aria-pressed={autopilot} aria-label="Budget autopilot" onClick={() => setAutopilot((value) => !value)}><span /></button></div><button className={`button ${running ? "button-strong" : "button-primary"}`} onClick={() => setRunning((value) => !value)}><Icon name={running ? "pause" : "play"} size={14} />{running ? "Pause all sends" : "Resume sends"}</button></div>
      </section>

      <div className="outreach-layout">
        <section className="inbox-card card">
          <div className="inbox-head"><div><h2>Signal inbox</h2><span className="inbox-badge">3</span></div><button className="icon-button" aria-label="Filter inbox"><Icon name="settings" size={16} /></button></div>
          <div className="inbox-tabs"><button className="active">Needs attention</button><button>All replies</button><button>Sent</button></div>
          <div className="inbox-list">
            {conversations.map((conversation) => (
              <button className={conversation.id === selectedId ? "selected" : ""} onClick={() => { setSelectedId(conversation.id); setSent(false); }} key={conversation.id}>
                <span className="person-glyph">{conversation.person.split(" ").map((part) => part[0]).join("")}</span>
                <span className="inbox-copy"><strong>{conversation.person}<small>{conversation.receivedAt}</small></strong><b>{conversation.company} · {conversation.role}</b><em>{conversation.preview}</em></span>
                {conversation.needsHuman ? <span className="needs-human-dot" title="Needs a person" aria-label="Needs a person" /> : null}
              </button>
            ))}
          </div>
        </section>

        <AnimatePresence mode="wait">
          <motion.section key={selected.id} className="conversation-card card" initial={reduceMotion ? false : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
            <div className="conversation-head"><div><span className="person-glyph large">{selected.person.split(" ").map((part) => part[0]).join("")}</span><span><strong>{selected.person}</strong><small>{selected.role} at {selected.company}</small></span></div><button className="icon-button" aria-label="Conversation options"><Icon name="more" /></button></div>
            <div className="classification-strip"><span><Icon name="tag" size={15} /><strong>Classified: {selected.classification}</strong><small>{Math.round(selected.confidence * 100)}% confidence</small></span>{selected.needsHuman ? <StatusPill label="Human required" tone="strong" /> : <StatusPill label="Safe to draft" tone="accent" />}</div>
            <div className="thread">
              <div className="thread-message outbound"><span><small>You · Monday 10:14</small><p>Noticed {selected.company} has a strong point of view on product work. Curious whether keeping outbound consistent still sits with the partners?</p></span></div>
              <div className="thread-message inbound"><span><small>{selected.person} · {selected.receivedAt}</small><p>{selected.preview}</p></span></div>
            </div>
            <div className="reply-composer">
              <div className="reply-evidence"><Icon name="book" size={14} /><span>Draft uses 2 approved facts and no unverified claims</span><button>Inspect</button></div>
              <textarea defaultValue={selected.needsHuman ? `Hi ${selected.person.split(" ")[0]},\n\nThanks for pointing me in the right direction. I’ll keep the note short and send it to Chioma with the context you shared.\n\nBest,\nMerismos team` : `Hi ${selected.person.split(" ")[0]},\n\nYes—we can work with Pipedrive. The first step is a read-only sync so Merismos can exclude active customers and connect replies to real opportunities.\n\nWould a 20-minute walkthrough on Thursday be useful?`} aria-label="Reply draft" />
              <div className="reply-actions"><span><Icon name="clock" size={13} />Auto-send is off for this conversation</span><button className="button button-primary button-small" onClick={() => setSent(true)} disabled={sent}>{sent ? <><Icon name="check" size={14} />Sent</> : <>Send reply <Icon name="send" size={13} /></>}</button></div>
            </div>
          </motion.section>
        </AnimatePresence>
      </div>
    </>
  );
}
