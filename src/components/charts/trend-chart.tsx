"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyPoint } from "@/lib/ads/types";
import { count, dayLabel, moneyFull, moneyTick, niceMax } from "./format";

/**
 * Money spent per day (a line with a light wash) above results per day
 * (columns), sharing one date axis: two charts, never two scales on one.
 * A vertical line follows the pointer or the arrow keys and reads out both
 * numbers for that day; the same numbers sit in a table under the chart.
 */

const SPEND_H = 150;
const RESULTS_H = 84;
const LEFT = 52;
const RIGHT = 12;
const GAP = 26;

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** A column with a 4px rounded top and a square foot on the baseline. */
function column(x: number, top: number, width: number, base: number): string {
  const height = base - top;
  if (height <= 0) return "";
  const r = Math.min(4, width / 2, height);
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${base}Z`;
}

export function TrendChart({ points, currency, resultWord = "Results" }: { points: DailyPoint[]; currency: string; resultWord?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const n = points.length;
  const plotW = Math.max(0, width - LEFT - RIGHT);
  const slot = n > 0 ? plotW / n : 0;
  const xAt = (index: number) => LEFT + slot * index + slot / 2;

  const spendMax = niceMax(Math.max(...points.map((point) => point.spend), 0));
  const resultsMax = niceMax(Math.max(...points.map((point) => point.results), 0));
  const spendY = (value: number) => 8 + (1 - value / spendMax) * (SPEND_H - 8);
  const resultsTop = SPEND_H + GAP;
  const resultsY = (value: number) => resultsTop + (1 - value / resultsMax) * RESULTS_H;
  const base = resultsTop + RESULTS_H;
  const height = base + 22;

  const line = points.map((point, index) => `${index ? "L" : "M"}${xAt(index).toFixed(1)},${spendY(point.spend).toFixed(1)}`).join("");
  const area = n ? `${line}L${xAt(n - 1).toFixed(1)},${SPEND_H}L${xAt(0).toFixed(1)},${SPEND_H}Z` : "";
  const barW = Math.min(24, Math.max(2, slot - 2));
  const ticks = n ? [0, Math.floor((n - 1) / 2), n - 1] : [];
  const totalSpend = points.reduce((sum, point) => sum + point.spend, 0);
  const totalResults = points.reduce((sum, point) => sum + point.results, 0);

  function pick(clientX: number) {
    const box = ref.current?.getBoundingClientRect();
    if (!box || !slot) return;
    setActive(Math.min(n - 1, Math.max(0, Math.floor((clientX - box.left - LEFT) / slot))));
  }

  function onKey(event: React.KeyboardEvent) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      setActive((current) => Math.min(n - 1, Math.max(0, (current ?? n - 1) + (event.key === "ArrowRight" ? 1 : -1))));
    }
    if (event.key === "Escape") setActive(null);
  }

  const shown = active !== null ? points[active] : null;
  const tipLeft = active !== null ? Math.min(Math.max(xAt(active), 90), Math.max(90, width - 90)) : 0;

  return (
    <div className="trend-chart">
      <div
        ref={ref}
        className="trend-plot"
        tabIndex={0}
        role="group"
        aria-label={`Money spent and ${resultWord.toLowerCase()} per day for the last ${n} days. ${moneyFull(totalSpend, currency)} spent, ${count(totalResults)} ${resultWord.toLowerCase()}. Use the arrow keys to read each day.`}
        onPointerMove={(event) => pick(event.clientX)}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        {width > 0 ? (
          <svg width={width} height={height} aria-hidden="true">
            {[0, 0.5, 1].map((share) => (
              <g key={`s${share}`}>
                <line className="trend-grid" x1={LEFT} x2={width - RIGHT} y1={spendY(spendMax * share)} y2={spendY(spendMax * share)} />
                <text className="trend-tick" x={LEFT - 8} y={spendY(spendMax * share) + 4} textAnchor="end">{moneyTick(spendMax * share, spendMax, currency)}</text>
              </g>
            ))}
            <path className="trend-area" d={area} />
            <path className="trend-line" d={line} />
            {[0, 1].map((share) => (
              <g key={`r${share}`}>
                <line className="trend-grid" x1={LEFT} x2={width - RIGHT} y1={resultsY(resultsMax * share)} y2={resultsY(resultsMax * share)} />
                <text className="trend-tick" x={LEFT - 8} y={resultsY(resultsMax * share) + 4} textAnchor="end">{count(resultsMax * share)}</text>
              </g>
            ))}
            {points.map((point, index) => (
              <path key={point.date} className={`trend-column${active === index ? " is-active" : ""}`} d={column(xAt(index) - barW / 2, resultsY(point.results), barW, base)} />
            ))}
            {ticks.map((index) => (
              <text key={`x${index}`} className="trend-tick" x={xAt(index)} y={base + 16} textAnchor={index === 0 ? "start" : index === n - 1 ? "end" : "middle"}>{dayLabel(points[index].date)}</text>
            ))}
            {n ? <circle className="trend-end" cx={xAt(n - 1)} cy={spendY(points[n - 1].spend)} r={4} /> : null}
            {active !== null ? (
              <>
                <line className="trend-cross" x1={xAt(active)} x2={xAt(active)} y1={4} y2={base} />
                <circle className="trend-end" cx={xAt(active)} cy={spendY(points[active].spend)} r={4} />
              </>
            ) : null}
          </svg>
        ) : (
          <div style={{ height }} />
        )}
        <span className="trend-axis-label trend-axis-spend">Spent</span>
        <span className="trend-axis-label trend-axis-results" style={{ top: resultsTop - 18 }}>{resultWord}</span>
        {shown ? (
          <div className="trend-tip" style={{ left: tipLeft }} role="status">
            <span className="trend-tip-date">{dayLabel(shown.date)}</span>
            <span><i className="key-line" /> <strong>{moneyFull(shown.spend, currency)}</strong> spent</span>
            <span><i className="key-block" /> <strong>{count(shown.results)}</strong> {resultWord.toLowerCase()}</span>
          </div>
        ) : null}
      </div>
      <details className="chart-table">
        <summary>Show the numbers</summary>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Day</th><th>Spent</th><th>{resultWord}</th></tr></thead>
            <tbody>
              {[...points].reverse().map((point) => (
                <tr key={point.date}><td>{dayLabel(point.date)}</td><td>{moneyFull(point.spend, currency)}</td><td>{point.results}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
