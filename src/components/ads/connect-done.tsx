"use client";

import { useEffect, useState } from "react";
import { HANDOFF_CHANNEL, type HandoffMessage } from "@/lib/connect/handoff";

/**
 * Runs in the sign-in tab once the platform sends the person back. If the Ads
 * tab that started it is still open, it takes the result and this tab closes.
 * Otherwise this tab shows the Ads screen itself.
 */
export function ConnectDone() {
  const [target, setTarget] = useState("/ads");
  const [left, setLeft] = useState(false);

  useEffect(() => {
    const next = `/ads${window.location.search}`;
    setTarget(next);
    if (typeof BroadcastChannel === "undefined") {
      window.location.replace(next);
      return;
    }
    const id = crypto.randomUUID();
    const channel = new BroadcastChannel(HANDOFF_CHANNEL);
    let taken = false;
    channel.onmessage = (event: MessageEvent<HandoffMessage>) => {
      if (event.data?.type !== "ack" || event.data.id !== id || taken) return;
      taken = true;
      window.close();
      // Some browsers only let a page close tabs it opened itself.
      setTimeout(() => setLeft(true), 400);
    };
    channel.postMessage({ type: "done", id, target: next } satisfies HandoffMessage);
    const fallback = setTimeout(() => {
      if (!taken) window.location.replace(next);
    }, 1200);
    return () => {
      clearTimeout(fallback);
      channel.close();
    };
  }, []);

  if (!left) return <p className="muted">Finishing&hellip;</p>;
  return (
    <>
      <h1>Done</h1>
      <p>Your Merismos tab shows the result. You can close this tab.</p>
      <a className="button button-small" href={target}>Open Ads here instead</a>
    </>
  );
}
