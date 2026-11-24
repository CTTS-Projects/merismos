import { Sparkline } from "./sparkline";

export type Delta = { text: string; good: boolean | null };

/** Label, value, an optional change against last week, and the trend behind it. */
export function StatTile({ label, value, note, delta, trend, trendLabel }: { label: string; value: string; note?: string; delta?: Delta | null; trend?: number[]; trendLabel?: string }) {
  return (
    <article className="card stat-tile">
      <span className="stat-label">{label}</span>
      <div className="stat-main">
        <strong className="stat-value">{value}</strong>
        {trend && trend.length > 1 ? <Sparkline values={trend} label={trendLabel ?? `${label}, day by day`} /> : null}
      </div>
      {delta ? <span className={`stat-delta${delta.good === false ? " bad" : delta.good ? " good" : ""}`}>{delta.text}</span> : note ? <span className="stat-note">{note}</span> : null}
    </article>
  );
}
