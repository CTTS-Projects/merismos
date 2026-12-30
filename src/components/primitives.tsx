import Image, { type StaticImageData } from "next/image";
import type { IconName } from "@/components/icon";
import { Icon } from "@/components/icon";
import type { Tone } from "@/lib/types";

/** A page's title and one plain sentence under it. */
export function PageHeader({ title, description, actions, icon, avatar, artwork }: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  icon?: IconName;
  avatar?: React.ReactNode;
  artwork?: StaticImageData;
}) {
  return (
    <header className={artwork ? "page-header page-header-illustrated" : "page-header"}>
      <div>
        <h1 className={icon || avatar ? "page-title-with-icon" : undefined}>
          {avatar ?? (icon ? <span className="page-title-icon"><Icon name={icon} size={21} /></span> : null)}
          {title}
        </h1>
        {description ? <p className="page-description">{description}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
      {artwork ? <Image className="page-header-artwork" src={artwork} alt="" sizes="(max-width: 640px) 100px, 180px" /> : null}
    </header>
  );
}

export function SectionTitle({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return <h2 className="section-title-with-icon"><Icon name={icon} size={17} />{children}</h2>;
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
