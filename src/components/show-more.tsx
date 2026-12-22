import { Icon } from "@/components/icon";

/** The rest of a page, folded: one main thing up front, everything else a click away. */
export function ShowMore({ hint, children, className = "" }: { hint: string; children: React.ReactNode; className?: string }) {
  return (
    <details className={`page-more ${className}`.trim()}>
      <summary>
        <span className="page-more-label">Show more<Icon name="chevronDown" size={16} /></span>
        <span className="page-more-hint">{hint}</span>
      </summary>
      <div className="page-more-body">{children}</div>
    </details>
  );
}
