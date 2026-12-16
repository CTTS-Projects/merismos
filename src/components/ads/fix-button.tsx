"use client";

import { useState, useTransition } from "react";
import { applyAdFix } from "@/app/actions/ads";
import { Icon } from "@/components/icon";

type Platform = { platform: "meta" | "google" | "tiktok" | "x" | "linkedin" | "microsoft" };
type Fix = ({ action: "pause" | "resume"; campaignId: string } | { action: "budget"; campaignId: string; dailyBudget: number }) & Platform;

/**
 * One approved change. The first click asks for confirmation in plain words;
 * only "Yes" sends it to the ad platform. In Example mode nothing is sent.
 */
export function FixButton({ fix, label, confirm, live, primary = false }: { fix: Fix; label: string; confirm: string; live: boolean; primary?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  if (message?.ok) return <p className="fix-result ok" role="status"><Icon name="check" size={15} />{message.text}</p>;

  if (asking) {
    return (
      <div className="fix-confirm" role="group" aria-label="Confirm change">
        <p>{confirm}</p>
        <div className="fix-confirm-actions">
          <button
            type="button"
            className="button button-primary button-small"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                if (!live) {
                  setMessage({ ok: true, text: "Example only: nothing was changed." });
                  return;
                }
                const result = await applyAdFix(fix);
                setMessage(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
                if (!result.ok) setAsking(false);
              })
            }
          >
            {pending ? "Working…" : "Yes, do it"}
          </button>
          <button type="button" className="button button-small" onClick={() => setAsking(false)} disabled={pending}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fix-start">
      <button type="button" className={primary ? "button button-primary button-small" : "button button-small"} onClick={() => setAsking(true)}>{label}</button>
      {message && !message.ok ? <p className="form-error" role="alert">{message.text}</p> : null}
    </div>
  );
}
