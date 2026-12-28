"use client";

import { ActionButton } from "@/components/action-button";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { CopyButton, Progress } from "@/components/research/shared";
import type { AdDrafts } from "@/lib/ads/types";

type Platform = "meta" | "google" | "tiktok" | "x" | "linkedin" | "microsoft";

/** "Write new versions" for one campaign whose ads have stopped working. */
export function ReviseDrafts({ platform, campaignId, campaignName, problem, live }: { platform: Platform; campaignId: string; campaignName: string; problem: string; live: boolean }) {
  const [result, setResult] = useState<AdDrafts | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function write() {
    setWorking(true);
    setError(null);
    try {
      const response = await fetch("/api/ads/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform, revise: { campaignId, campaignName, problem } }),
      });
      const body = (await response.json()) as AdDrafts & { error?: string };
      if (!response.ok || body.error) throw new Error(body.error ?? "Writing new versions failed.");
      setResult(body);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Writing new versions failed.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="revise">
      <div className="revise-start">
        <ActionButton className="button button-small" onClick={() => void write()} busy={working} busyLabel="Writing new versions…">
          {result ? "Write 6 more" : "Write new versions"}
        </ActionButton>
        {!result && !working ? <span className="muted">{live ? "About a minute, 2–5 cents." : "Example only."}</span> : null}
      </div>
      {working ? <Progress message={`Writing new versions for “${campaignName}”`} /> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {result ? (
        <ul className="draft-list compact">
          {result.drafts.slice(0, 6).map((draft, index) => (
            <li key={index} className="draft">
              <div className="draft-top">
                <span className="eyebrow">{draft.angle}</span>
                {result.mode === "development" ? <span className="nav-soon">Example</span> : null}
              </div>
              <p className="draft-text">{draft.primaryText}</p>
              <div className="draft-headline"><strong>{draft.headline}</strong><span>{draft.description}</span></div>
              {draft.unapproved.length ? (
                <p className="draft-warning"><Icon name="alert" size={14} />Uses something you haven&rsquo;t approved: {draft.unapproved.join("; ")}.</p>
              ) : null}
              <div className="draft-actions">
                <CopyButton text={`${draft.primaryText}\n\nHeadline: ${draft.headline}\nDescription: ${draft.description}`} label="Copy" />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
