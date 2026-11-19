"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";

const periods = ["7D", "30D", "90D"] as const;

const chartPath = "M0 190 C45 185, 50 160, 95 165 S150 180, 190 138 S255 150, 300 108 S370 130, 410 82 S475 100, 520 55 S565 72, 600 32";
const chartPoints = [{ x: 95, y: 165 }, { x: 190, y: 138 }, { x: 300, y: 108 }, { x: 410, y: 82 }, { x: 520, y: 55 }, { x: 600, y: 32 }];

export function MeasurementDashboard() {
  const [period, setPeriod] = useState<(typeof periods)[number]>("30D");

  return (
    <>
      <section className="truth-layers">
        <div className="truth-layer"><span className="truth-number">01</span><div><p>Delivery truth</p><strong>1,206 delivered</strong><small>Provider-confirmed events</small></div><StatusPill label="Reconciled" tone="accent" /></div>
        <div className="truth-connector"><Icon name="arrowRight" size={16} /></div>
        <div className="truth-layer"><span className="truth-number">02</span><div><p>Funnel truth</p><strong>$48.6k pipeline</strong><small>CRM-qualified opportunities</small></div><StatusPill label="Attributed" tone="accent" /></div>
        <div className="truth-connector"><Icon name="arrowRight" size={16} /></div>
        <div className="truth-layer"><span className="truth-number">03</span><div><p>Causal truth</p><strong>Not yet estimable</strong><small>Holdout reaches power in 12 days</small></div><StatusPill label="Learning" tone="neutral" /></div>
      </section>

      <div className="measurement-layout">
        <section className="pipeline-chart card">
          <div className="card-header"><div><h2>Qualified pipeline created</h2><p>Observed opportunity value by experiment cohort</p></div><div className="period-tabs">{periods.map((item) => <button className={period === item ? "active" : ""} onClick={() => setPeriod(item)} key={item}>{item}</button>)}</div></div>
          <div className="chart-head"><span><strong>{period === "7D" ? "$18,400" : period === "30D" ? "$48,600" : "$112,900"}</strong><small>CRM-attributed pipeline</small></span><span className="chart-lift"><Icon name="arrowUpRight" size={13} />24.8%</span></div>
          <div className="line-chart" aria-label="Pipeline trend chart">
            <div className="chart-grid"><i /><i /><i /><i /></div>
            <svg viewBox="0 0 600 210" preserveAspectRatio="none">
              <path className="chart-area" d={`${chartPath} L600 210 L0 210 Z`} />
              <path className="chart-line" d={chartPath} pathLength={1} />
            </svg>
            {/* Points are HTML so they stay square when the chart stretches horizontally. */}
            <div className="chart-points" aria-hidden="true">
              {chartPoints.map((point, i) => <i key={point.x} style={{ left: `${(point.x / 600) * 100}%`, top: `${(point.y / 210) * 100}%`, animationDelay: `${700 + i * 60}ms` }} />)}
            </div>
            <div className="chart-axis"><span>20 Oct</span><span>27 Oct</span><span>3 Nov</span><span>10 Nov</span><span>17 Nov</span></div>
          </div>
        </section>

        <section className="attribution-card card">
          <div className="card-header"><div><h2>What the number means</h2><p>Evidence before explanation</p></div><Icon name="book" size={17} /></div>
          <div className="attribution-body">
            <div className="attribution-figure"><span>Attributed</span><strong>$48.6k</strong><small>Opportunities created after an experiment touch</small></div>
            <div className="attribution-figure muted-figure"><span>Incremental estimate</span><strong>Pending</strong><small>We need 12 more days of persistent holdout data</small></div>
            <div className="analyst-note"><span><Icon name="scan" size={16} /></span><div><strong>Merismos analysis</strong><p>Pipeline grew mainly because qualified reply volume increased. Win-rate evidence is still too early, so the system has not projected revenue.</p><small>Fact-grounded · 6 linked queries</small></div></div>
          </div>
        </section>
      </div>

      <div className="measurement-bottom">
        <section className="card funnel-card"><div className="card-header"><div><h2>Revenue funnel</h2><p>One cohort, no mixed denominators</p></div><StatusPill label="30 days" tone="neutral" /></div><div className="funnel-steps">{[
          ["Eligible contacts","1,284","100%"],["Delivered","1,206","93.9%"],["Qualified replies","41","3.4%"],["Held meetings","12","29.3%"],["Opportunities","7","58.3%"],["Won","2","28.6%"]
        ].map(([label,value,rate],index) => <div key={label}><span className="funnel-bar" style={{ width: `${100-index*13}%` }}><i /></span><span><strong>{value}</strong><small>{label}</small></span><em>{rate}</em></div>)}</div></section>
        <section className="card quality-card"><div className="card-header"><div><h2>Measurement quality</h2><p>Can the agents trust these inputs?</p></div><span className="quality-score">94<small>/ 100</small></span></div><div className="quality-list"><div><span><Icon name="checkCircle" size={15} />CRM outcome coverage</span><strong>98%</strong></div><div><span><Icon name="checkCircle" size={15} />Event deduplication</span><strong>100%</strong></div><div><span><Icon name="activity" size={15} />Source freshness</span><strong>9 min</strong></div><div className="warn"><span><Icon name="clock" size={15} />Refund adjustment</span><strong>Pending</strong></div></div></section>
      </div>
    </>
  );
}
