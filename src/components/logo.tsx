import Link from "next/link";

/**
 * The Merismos mark: the apportioned square.
 * "Merismos" (μερισμός) means apportionment — a whole with one share set apart.
 * The ink body is the business; the cinnabar square is the portion Merismos
 * decides to allocate (a market, a budget, a next move).
 */
export function BrandMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path className="mark-body" d="M3 3h11v7h7v11H3V3Z" fill="currentColor" />
      <rect className="mark-share" x="16" y="3" width="5" height="5" fill="currentColor" />
    </svg>
  );
}

export function Logo({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  return (
    <Link href="/" className="brand" aria-label="Merismos home" onNavigate={onNavigate}>
      <BrandMark />
      {compact ? null : <span className="brand-word">merismos</span>}
    </Link>
  );
}
