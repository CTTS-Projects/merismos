"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import { segments } from "@/lib/demo-data";
import { segmentTone } from "@/lib/tone";

// Node size follows fit score; the approved offer sits at the centre of the map.
const origin = { x: 50, y: 50 };
const positions = [
  { x: 27, y: 27, size: 88 },
  { x: 74, y: 30, size: 78 },
  { x: 25, y: 73, size: 70 },
  { x: 73, y: 74, size: 62 },
];

export function MarketExplorer() {
  const [selected, setSelected] = useState(0);
  const reduceMotion = useReducedMotion();
  const segment = segments[selected];

  return (
    <div className="market-layout">
      <section className="market-canvas card">
        <div className="market-toolbar">
          <span className="market-search"><Icon name="search" size={14} /><input aria-label="Filter market map" placeholder="Filter the market map" /></span>
          <span className="market-legend"><span><i />Live experiment</span><span><b />No live experiment</span></span>
        </div>
        <div className="market-map">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {positions.map((point, index) => (
              <line key={index} x1={origin.x} y1={origin.y} x2={point.x} y2={point.y} className={selected === index ? "active" : ""} />
            ))}
          </svg>
          <span className="market-origin" style={{ left: `${origin.x}%`, top: `${origin.y}%` }}><i />Merismos<small>Approved offer</small></span>
          {segments.map((item, index) => {
            const point = positions[index];
            return (
              <motion.button
                key={item.id}
                className={`market-node node-${item.status}${selected === index ? " selected" : ""}`}
                style={{ left: `${point.x}%`, top: `${point.y}%`, width: point.size, height: point.size }}
                onClick={() => setSelected(index)}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: selected === index ? 1.08 : 1 }}
                transition={{ delay: index * 0.09, type: "spring", stiffness: 220, damping: 18 }}
                aria-label={`Select ${item.name}`}
              >
                <strong>{item.fit}</strong><small>{item.name}</small>
              </motion.button>
            );
          })}
        </div>
        <div className="market-map-foot"><span><Icon name="radar" size={14} />Graph refreshed 14 minutes ago</span><span>Company counts are estimates · data coverage 91%</span></div>
      </section>

      <aside className="market-detail card" key={segment.id}>
        <div className="market-detail-head">
          <span className="market-fit-score">{segment.fit}<small>Fit</small></span>
          <div><StatusPill label={segment.status} tone={segmentTone(segment.status)} pulse={segment.status === "testing"} /><h2>{segment.name}</h2></div>
        </div>
        <p className="market-angle">“{segment.angle}”</p>
        <div className="market-stats"><div><strong>{segment.companies.toLocaleString()}</strong><small>companies</small></div><div><strong>{segment.contacts.toLocaleString()}</strong><small>contacts found</small></div><div><strong>{segment.cpl ? `$${segment.cpl}` : "—"}</strong><small>cost / lead</small></div></div>
        <div className="criterion-block"><p>Why this market fits</p>{segment.evidence.map((item) => <span key={item}><Icon name="check" size={13} />{item}</span>)}</div>
        <div className="criterion-block risks"><p>What could weaken the result</p>{segment.risks.map((item) => <span key={item}><Icon name="activity" size={13} />{item}</span>)}</div>
        <div className="market-actions"><button className="button">See companies</button><button className="button button-primary"><Icon name="flask" size={14} />Design experiment</button></div>
      </aside>
    </div>
  );
}
