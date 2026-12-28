"use client";

import { ActionButton } from "@/components/action-button";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { CopyButton, Progress } from "@/components/research/shared";
import type { AdDrafts } from "@/lib/ads/types";

const WHERE = { meta: "Facebook Ads Manager", google: "Google Ads", tiktok: "TikTok Ads Manager", x: "X Ads", linkedin: "LinkedIn Campaign Manager", microsoft: "Microsoft Ads" } as const;

/** "Write new ads": drafts from approved facts and customers' words, in the format of the platform on screen. */
export function AdDraftsTool({ initial, live, platform = "meta" }: { initial: AdDrafts | null; live: boolean; platform?: keyof typeof WHERE }) {
  const [result, setResult] = useState<AdDrafts | null>(initial);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function write() {
    setWorking(true);
    setError(null);
    try {
      const response = await fetch("/api/ads/drafts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform }) });
      const body = (await response.json()) as AdDrafts & { error?: string };
      if (!response.ok || body.error) throw new Error(body.error ?? "Writing ads failed.");
      setResult(body);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Writing ads failed.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="card" id="new-ads">
      <div className="card-header">
        <div>
          <h2>New ad ideas</h2>
          <p>Written from the facts you approved and your customers&rsquo; own words, in {WHERE[platform]}&rsquo;s format. Copy one in to try it.</p>
        </div>
      </div>
      <div className="tool-body">
        <div className="tool-actions">
          <ActionButton className="button button-primary" onClick={() => void write()} busy={working} busyLabel="Writing ads…">
            {result ? "Write 6 more" : "Write 6 new ads"} <Icon name="arrowRight" size={16} />
          </ActionButton>
          <span className="muted">{live ? "Takes about a minute. Costs about 2–5 cents." : "You'll see examples until your AI key is added."}</span>
        </div>
        {working ? <Progress message="Writing ads from your approved facts" /> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </div>
      {result ? (
        <ul className="draft-list">
          {result.drafts.map((draft, index) => (
            <li key={index} className="draft">
              <div className="draft-top">
                <span className="eyebrow">{draft.angle}</span>
                {result.mode === "development" ? <span className="nav-soon">Example</span> : null}
              </div>
              <p className="draft-text">{draft.primaryText}</p>
              <div className="draft-headline">
                <strong>{draft.headline}</strong>
                <span>{draft.description}</span>
              </div>
              {draft.unapproved.length ? (
                <p className="draft-warning"><Icon name="alert" size={14} />Uses something you haven&rsquo;t approved: {draft.unapproved.join("; ")}. Check it before using this ad.</p>
              ) : draft.claimsUsed.length ? (
                <p className="draft-facts"><Icon name="check" size={14} />Only uses approved facts</p>
              ) : null}
              <div className="draft-actions">
                <CopyButton text={`${draft.primaryText}\n\nHeadline: ${draft.headline}\nDescription: ${draft.description}`} label="Copy ad" />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
