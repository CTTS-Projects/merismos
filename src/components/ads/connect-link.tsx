"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * A Connect button that opens the platform's sign-in in a new tab. When the
 * person comes back to this tab, it reloads once, so a connection finished in
 * the other tab shows here too.
 */
export function ConnectLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  const router = useRouter();
  const opened = useRef(false);

  useEffect(() => {
    const back = () => {
      if (!opened.current || document.visibilityState !== "visible") return;
      opened.current = false;
      router.refresh();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [router]);

  return (
    <a className={className} href={href} target="_blank" rel="noopener" onClick={() => { opened.current = true; }}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
