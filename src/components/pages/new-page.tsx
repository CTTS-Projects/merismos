"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startBlankPage } from "@/app/actions/pages";
import { Icon } from "@/components/icon";

/** Start a landing page: written by AI from approved facts, or blank. */
export function NewPage({ live, signedIn, ready }: { live: boolean; signedIn: boolean; ready: boolean }) {
  const router = useRouter();
  const [goal, setGoal] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blankPending, startBlank] = useTransition();

  async function write() {
    if (goal.trim().length < 3) return setError("Say what the page is for, e.g. “book a free call”.");
    setError(null);
    setWorking(true);
    try {
      const response = await fetch("/api/pages/write", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal }) });
      const data = (await response.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!response.ok || !data.id) throw new Error(data.error ?? "Writing the page failed. Try again.");
      router.push(`/pages/${data.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Writing the page failed. Try again.");
      setWorking(false);
    }
  }

  function blank() {
    setError(null);
    startBlank(async () => {
      const result = await startBlankPage();
      if (result && !result.ok) setError(result.error);
    });
  }

  const disabled = !signedIn || !ready;
  return (
    <section className="card tool-input">
      <div className="card-header">
        <div>
          <h2>Make a landing page</h2>
          <p>Merismos writes two versions from your approved facts. You edit them, then put the page live and use its address in your ads.</p>
        </div>
      </div>
      <div className="tool-body">
        <label className="field">
          <span>What should visitors do?</span>
          <input value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="Book a free 15-minute call" maxLength={200} disabled={disabled} />
        </label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {!signedIn ? <p className="muted">Sign in to make landing pages.</p> : !ready ? <p className="form-error" role="alert">The database needs updating first: migration 0011 runs on the next deploy.</p> : null}
        <div className="tool-actions">
          <button className="button button-primary" type="button" onClick={() => void write()} disabled={disabled || working || !live}>
            {working ? "Writing…" : "Write it for me"}
            {working ? null : <Icon name="arrowRight" size={16} />}
          </button>
          <button className="button" type="button" onClick={blank} disabled={disabled || blankPending || working}>
            {blankPending ? "Starting…" : "Start from a blank page"}
          </button>
          <span className="muted">{live ? "About 20 seconds. Costs about 1–3 cents." : "Add your AI key to have it written for you."}</span>
        </div>
      </div>
    </section>
  );
}
