"use client";

import { useState, useTransition } from "react";
import { unsubscribe } from "@/app/actions/unsubscribe";

/** A button, not a link that unsubscribes on opening, so email scanners can't unsubscribe people by accident. */
export function UnsubscribeButton({ token }: { token: string }) {
  const [state, setState] = useState<"ready" | "done" | "failed">("ready");
  const [business, setBusiness] = useState("");
  const [pending, start] = useTransition();
  if (state === "done") return <p role="status">Done. You won&rsquo;t get any more of these emails from {business}.</p>;
  return (
    <>
      <button className="lp-button" type="button" disabled={pending} onClick={() => start(async () => {
        const name = await unsubscribe(token);
        if (name) {
          setBusiness(name);
          setState("done");
        } else setState("failed");
      })}>{pending ? "Working…" : "Unsubscribe"}</button>
      {state === "failed" ? <p className="lp-error" role="alert">That link doesn&rsquo;t work any more. If you keep getting emails, reply to one and ask to be removed.</p> : null}
    </>
  );
}
