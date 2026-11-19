"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import { experiments } from "@/lib/demo-data";
import { experimentTone } from "@/lib/tone";

const tabs = ["All", "Needs review", "Running", "Complete"] as const;

export function ExperimentWorkspace() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("All");
  const [selected, setSelected] = useState(experiments[0]);
  const reduceMotion = useReducedMotion();

  const filtered = useMemo(() => {
    if (tab === "All") return experiments;
    if (tab === "Needs review") return experiments.filter((item) => item.status === "review");
    if (tab === "Running") return experiments.filter((item) => item.status === "running" || item.status === "measuring");
    return experiments.filter((item) => item.status === "complete");
  }, [tab]);

  return (
    <>
      <section className="experiment-summary-strip">
        <div><span className="summary-icon"><Icon name="trend" size={16} /></span><span><small>Leading treatment</small><strong>Proof before product</strong></span><b>+81% qualified replies</b></div>
        <div><span className="summary-icon"><Icon name="flask" size={16} /></span><span><small>Decisions this week</small><strong>2 expected</strong></span><b>1 needs you</b></div>
        <div><span className="summary-icon"><Icon name="activity" size={16} /></span><span><small>Spend protected</small><strong>$312 avoided</strong></span><b>from stopped tests</b></div>
      </section>

      <div className="experiment-tabs" role="tablist" aria-label="Experiment filters">
        {tabs.map((item) => <button role="tab" aria-selected={tab === item} className={tab === item ? "active" : ""} onClick={() => setTab(item)} key={item}>{item}<span>{item === "All" ? 4 : item === "Needs review" ? 1 : item === "Running" ? 2 : 1}</span></button>)}
      </div>

      <div className="experiment-layout">
        <section className="card experiment-table-card">
          <div className="table-scroll">
            <table className="data-table experiment-table">
              <thead><tr><th>Experiment</th><th>Status</th><th>Progress</th><th>Current read</th><th>Decision</th></tr></thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {filtered.map((experiment) => (
                    <motion.tr
                      key={experiment.id}
                      initial={reduceMotion ? false : { opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setSelected(experiment)}
                      className={selected.id === experiment.id ? "selected-row" : ""}
                    >
                      <td><div className="table-primary"><strong>{experiment.name}</strong><small>{experiment.segment} · {experiment.channel}</small></div></td>
                      <td><StatusPill label={experiment.status} tone={experimentTone(experiment.status)} pulse={experiment.status === "running"} /></td>
                      <td><div className="table-progress"><span className="progress-track"><i className="progress-fill" style={{ width: `${experiment.progress}%` }} /></span><small>{experiment.progress}%</small></div></td>
                      <td>{experiment.result}</td>
                      <td className="muted nowrap">{experiment.decisionDate}</td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        </section>

        <AnimatePresence mode="wait">
          <motion.aside key={selected.id} className="experiment-detail card" initial={reduceMotion ? false : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }}>
            <div className="experiment-detail-top"><StatusPill label={selected.status} tone={experimentTone(selected.status)} /><button className="icon-button" aria-label="More experiment options"><Icon name="more" /></button></div>
            <p className="eyebrow">{selected.id}</p>
            <h2>{selected.name}</h2>
            <p className="experiment-hypothesis">{selected.hypothesis}</p>
            <div className="experiment-rule"><span><Icon name="target" size={15} /></span><div><small>Primary decision metric</small><strong>{selected.primaryMetric}</strong><p>Decide after at least 400 deliveries and 7 full days.</p></div></div>
            <dl className="experiment-facts"><div><dt>Audience</dt><dd>{selected.segment}</dd></div><div><dt>Current read</dt><dd>{selected.result}</dd></div><div><dt>Next decision</dt><dd>{selected.decisionDate}</dd></div></dl>
            <div className="confidence-chart">
              <div><span>Confidence in treatment</span><strong>{selected.status === "review" ? "—" : "91%"}</strong></div>
              <span className="confidence-track"><i style={{ width: selected.status === "review" ? "0%" : "91%" }} /></span>
              <small>Merismos will not call a winner before the declared threshold.</small>
            </div>
            <button className="button button-primary">Open experiment <Icon name="arrowRight" size={14} /></button>
          </motion.aside>
        </AnimatePresence>
      </div>
    </>
  );
}
