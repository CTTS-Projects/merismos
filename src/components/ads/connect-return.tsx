"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { HANDOFF_CHANNEL, safeAdsTarget, type HandoffMessage } from "@/lib/connect/handoff";

/**
 * Sits on the Ads screen. When a sign-in started from here finishes in its own
 * tab, this shows the result here and lets that tab close.
 */
export function ConnectReturn() {
  const router = useRouter();

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(HANDOFF_CHANNEL);
    channel.onmessage = (event: MessageEvent<HandoffMessage>) => {
      if (event.data?.type !== "done") return;
      const target = safeAdsTarget(event.data.target);
      if (!target) return;
      channel.postMessage({ type: "ack", id: event.data.id } satisfies HandoffMessage);
      // The Ads screen is built fresh on every visit, so this also shows the new connection.
      router.replace(target, { scroll: false });
      window.focus();
    };
    return () => channel.close();
  }, [router]);

  return null;
}
