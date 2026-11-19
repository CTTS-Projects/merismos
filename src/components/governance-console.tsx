"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import type { Tone } from "@/lib/types";

const initialControls = [
  { id: "research", name: "Market research", description: "Read approved sources and propose segments", level: 3, status: true },
  { id: "message", name: "Message drafting", description: "Draft from approved facts and brand boundaries", level: 3, status: true },
  { id: "launch", name: "Campaign launch", description: "Create and launch a new external campaign", level: 2, status: true },
  { id: "reply", name: "Low-risk replies", description: "Answer narrow factual questions after a delay", level: 2, status: true },
  { id: "budget", name: "Budget allocation", description: "Move spend between already approved experiments", level: 3, status: true },
  { id: "publish", name: "Public publishing", description: "Publish landing pages or SEO content", level: 1, status: false },
];

export function GovernanceConsole() {
  const [controls, setControls] = useState(initialControls);
  const [stopped, setStopped] = useState(false);
  const reduceMotion = useReducedMotion();

  function toggle(id: string) {
    setControls((current) => current.map((item) => item.id === id ? { ...item, status: !item.status } : item));
  }

  return (
    <>
      <section className={`emergency-control ${stopped ? "stopped" : ""}`}>
        <div className="emergency-icon"><Icon name={stopped ? "pause" : "shield"} size={21} /></div>
        <div><p className="eyebrow">Organization-wide control</p><h2>{stopped ? "Emergency stop is active" : "Every external action is currently governed"}</h2><p>{stopped ? "Sends, replies, publishing, and spend changes are blocked. Inbound events and audit records continue." : "A stop here overrides every workflow, schedule, approval, and connected provider."}</p></div>
        <button className={`button ${stopped ? "button-inverse" : "button-strong"}`} onClick={() => setStopped((value) => !value)}><Icon name={stopped ? "play" : "pause"} size={15} />{stopped ? "Resume governed work" : "Emergency stop"}</button>
      </section>

      <div className="governance-layout">
        <section className="card autonomy-card">
          <div className="card-header"><div><h2>Autonomy by capability</h2><p>Permission is specific; there is no global “full autonomy” switch</p></div><StatusPill label="6 capabilities" tone="neutral" /></div>
          <div className="autonomy-list">
            {controls.map((control) => (
              <div className="autonomy-row" key={control.id}>
                <span className={`autonomy-level level-${control.level}`}>{control.level}</span>
                <span className="autonomy-copy"><strong>{control.name}</strong><small>{control.description}</small></span>
                <span className="level-name">{control.level === 1 ? "Draft" : control.level === 2 ? "Approve to act" : "Guarded autopilot"}</span>
                <button className={`switch ${control.status && !stopped ? "on" : ""}`} disabled={stopped} aria-pressed={control.status} aria-label={`${control.name} enabled`} onClick={() => toggle(control.id)}><span /></button>
              </div>
            ))}
          </div>
        </section>

        <aside className="card policy-card">
          <div className="card-header"><div><h2>Hard controls</h2><p>Always checked at action time</p></div><Icon name="lock" size={17} /></div>
          <div className="policy-list">
            {["Global and workspace suppression", "Jurisdiction and entity eligibility", "Daily and monthly budget ceilings", "Approved sender identity", "Claim evidence and expiry", "Domain health circuit breaker"].map((item, index) => <div key={item}><span><Icon name="check" size={12} /></span><strong>{item}</strong><small>Policy {index < 2 ? "required" : "active"}</small></div>)}
          </div>
          <button className="button">Open policy details <Icon name="arrowRight" size={14} /></button>
        </aside>
      </div>

      <section className="card audit-preview">
        <div className="card-header"><div><h2>Recent governed decisions</h2><p>Intent and outcome are recorded separately</p></div><button className="button button-small">Export log</button></div>
        <div className="audit-timeline">
          {[
            ["12:14","Allowed","Queued 38 approved messages","All send-time controls passed","accent"],
            ["11:48","Required approval","Proposed campaign budget increase","Portfolio delta exceeds automatic 10% limit","neutral"],
            ["10:31","Denied","Excluded contact from Studio North","Active opportunity exists in CRM","strong"],
            ["09:06","Allowed","Drafted response to Maya Chen","Draft only; no external write","accent"],
          ].map(([time,outcome,action,reason,tone], index) => <motion.div key={time} initial={reduceMotion ? false : { opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index*.08 }}><span className="audit-time">{time}</span><i className={`audit-node ${tone}`} /><span className="audit-copy"><strong>{action}</strong><small>{reason}</small></span><StatusPill label={outcome} tone={tone as Tone} /></motion.div>)}
        </div>
      </section>

      <AnimatePresence>{stopped ? <motion.div className="toast" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><Icon name="shield" size={15} />Emergency stop propagated to all external-action queues</motion.div> : null}</AnimatePresence>
    </>
  );
}
