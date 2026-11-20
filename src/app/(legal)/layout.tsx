import Link from "next/link";
import { Logo } from "@/components/logo";

/** Public pages (privacy, terms, data deletion): no sign-in, no app menu. */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="legal-shell">
      <header className="legal-head">
        <Logo />
        <nav aria-label="Legal">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/data-deletion">Delete your data</Link>
        </nav>
      </header>
      <main className="legal-page">{children}</main>
    </div>
  );
}
