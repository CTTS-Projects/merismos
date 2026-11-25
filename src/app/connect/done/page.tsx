import type { Metadata } from "next";
import { ConnectDone } from "@/components/ads/connect-done";

export const metadata: Metadata = { title: "Connecting", robots: { index: false } };

/** Where a platform's sign-in tab ends up. See src/lib/connect/handoff.ts. */
export default function ConnectDonePage() {
  return (
    <main className="connect-done">
      <ConnectDone />
    </main>
  );
}
