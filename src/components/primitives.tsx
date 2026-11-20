import type { IconName } from "@/components/icon";
import { Icon } from "@/components/icon";
import type { Tone } from "@/lib/types";

export function PageHeader({ eyebrow, title, description, actions, icon }: { eyebrow: string; title: string; description: string; actions?: React.ReactNode; icon?: IconName }) {
  return (
    <header className="page-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        {icon ? (
          <div className="header-title">
            <span className="header-tile" aria-hidden="true"><Icon name={icon} size={26} /></span>
            <h1>{title}</h1>
          </div>
        ) : (
          <h1>{title}</h1>
        )}
        <p className="page-description">{description}</p>
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

export function StatusPill({ label, tone = "neutral", pulse = false }: { label: string; tone?: Tone; pulse?: boolean }) {
  const text = label.charAt(0).toUpperCase() + label.slice(1);
  return <span className={`status-pill status-${tone}${pulse ? " pulse" : ""}`}>{text}</span>;
}

export function MetricCard({ label, value, change, direction = "up", note, icon }: { label: string; value: string; change?: string; direction?: "up" | "down" | "flat"; note?: string; icon: IconName }) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon name={icon} size={16} /></span></div>
      <strong className="metric-value">{value}</strong>
      <div className="metric-bottom">
        {change ? <span className={`metric-change ${direction}`}><Icon name={direction === "down" ? "arrowDownRight" : "arrowUpRight"} size={14} />{change}</span> : null}
        {note ? <span>{note}</span> : null}
      </div>
    </article>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} size={22} /></span>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}
