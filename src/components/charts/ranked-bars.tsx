/**
 * Ranked horizontal bars: one per row, largest first, value at the tip.
 * One hue; `highlight` rows take the accent and the rest go grey (emphasis).
 */
export type BarRow = { label: string; value: number; display: string; note?: string; highlight?: boolean };

export function RankedBars({ rows, caption, emphasis = false }: { rows: BarRow[]; caption: string; emphasis?: boolean }) {
  const max = Math.max(...rows.map((row) => row.value), 0) || 1;
  return (
    <figure className="ranked-bars">
      <ul aria-label={caption}>
        {rows.map((row) => (
          <li key={row.label} className={emphasis && !row.highlight ? "is-muted" : ""}>
            <span className="ranked-label">{row.label}{row.note ? <small>{row.note}</small> : null}</span>
            <span className="ranked-track" aria-hidden="true">
              <span className="ranked-fill" style={{ width: `${Math.max(1.5, (row.value / max) * 100)}%` }} />
            </span>
            <span className="ranked-value">{row.display}</span>
          </li>
        ))}
      </ul>
      <figcaption className="sr-only">{caption}</figcaption>
    </figure>
  );
}
