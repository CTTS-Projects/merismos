"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";

type DecisionState = "pending" | "approved" | "held";

const spineItems = [
  {
    type: "evidence",
    label: "Evidence",
    title: "The proof-led opener is outperforming control",
    body: "Across 412 delivered emails, qualified replies are 3.8% versus 2.1%. The result has cleared the minimum sample rule.",
    meta: "4 sources · refreshed 8 min ago",
    icon: "book" as const,
  },
  {
    type: "decision",
    label: "Agent decision",
    title: "Move a small share of spend to the winning treatment",
    body: "Merismos proposes a 20% daily-budget increase while preserving the control group and the $900 monthly cap.",
    meta: "Policy v0.8 · confidence 91%",
    icon: "split" as const,
  },
  {
    type: "approval",
    label: "Your approval",
    title: "Increase from $20 to $24 per day?",
    body: "Maximum additional exposure: $28 before the next review on 21 November. No audience or message changes.",
    meta: "Budget change · reversible",
    icon: "lock" as const,
  },
  {
    type: "outcome",
    label: "Expected outcome",
    title: "More evidence, without losing the baseline",
    body: "The experiment should reach its next precision threshold about two days earlier.",
    meta: "Estimate, not a guarantee",
    icon: "target" as const,
  },
];

export function OperatorConsole() {
  const [decision, setDecision] = useState<DecisionState>("pending");
  const reduceMotion = useReducedMotion();

  return (
    <section className="operator-console">
      <div className="operator-console-head">
        <div>
          <span className="live-signal"><i />Decision spine</span>
          <h2>One controlled move can accelerate the current winner.</h2>
        </div>
        <StatusPill
          label={decision === "pending" ? "Needs you" : decision === "approved" ? "Approved" : "Held"}
          tone={decision === "pending" ? "strong" : decision === "approved" ? "accent" : "neutral"}
          pulse={decision === "pending"}
        />
      </div>

      <div className="decision-spine">
        <motion.div
          className="spine-progress"
          initial={reduceMotion ? false : { scaleX: 0 }}
          animate={{ scaleX: decision === "approved" ? 1 : 2 / 3 }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        />
        {spineItems.map((item, index) => (
          <motion.article
            key={item.type}
            className={`spine-item spine-${item.type}`}
            initial={reduceMotion ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.11, duration: 0.45 }}
          >
            <span className="spine-node"><Icon name={item.icon} size={15} /></span>
            <div className="spine-copy">
              <p className="spine-label">{item.label}</p>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
              <small>{item.meta}</small>
            </div>
            {item.type === "approval" ? (
              <div className="spine-actions">
                <button className="button button-small" onClick={() => setDecision("held")}>Hold</button>
                <button className="button button-primary button-small" onClick={() => setDecision("approved")}><Icon name="check" size={14} />Approve</button>
              </div>
            ) : null}
          </motion.article>
        ))}
      </div>

      <AnimatePresence>
        {decision !== "pending" ? (
          <motion.div
            className={`decision-confirmation ${decision}`}
            initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span><Icon name={decision === "approved" ? "checkCircle" : "pause"} size={17} /></span>
            <div>
              <strong>{decision === "approved" ? "Budget change approved" : "Experiment held at the current budget"}</strong>
              <small>{decision === "approved" ? "The new limit starts with the next sending window. You can reverse it at any time." : "Merismos will keep gathering data at $20/day and ask again only if the evidence changes."}</small>
            </div>
            <button className="button button-small" onClick={() => setDecision("pending")}>Undo</button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
