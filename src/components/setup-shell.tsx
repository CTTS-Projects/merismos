"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { finishSetupLater } from "@/app/actions/setup";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { PendingButton } from "@/components/pending-button";
import { WorkspaceLink } from "@/components/workspace-link";
import { startHref, stepAfter, stepBefore } from "@/lib/setup";
import { STEPS, type Progress, type Step } from "@/lib/steps";

/**
 * Setup, one step at a time: no menu, just where you are, a way back, a way
 * on, and "Finish later" for the full app.
 */
export function SetupShell({ step, progress, searchButton, children }: { step: Step; progress: Progress; searchButton: React.ReactNode; children: React.ReactNode }) {
  const router = useRouter();
  // A finished check or analysis can tick this step off: fetch the new progress.
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("merismos:run-complete", refresh);
    return () => window.removeEventListener("merismos:run-complete", refresh);
  }, [router]);

  const before = stepBefore(step, progress);
  const after = stepAfter(step, progress);
  const state = progress[step.key];
  const done = state === "done" || state === "skipped";
  const doneCount = STEPS.filter((other) => progress[other.key] === "done" || progress[other.key] === "skipped").length;

  return (
    <div className="setup-shell">
      <header className="setup-bar">
        <Logo />
        <div className="setup-progress">
          <p>
            Step {step.number} of {STEPS.length}
            <span className="setup-step-name"> · {step.label}</span>
          </p>
          <ol className="setup-segments" aria-label={`${doneCount} of ${STEPS.length} steps done`}>
            {STEPS.map((other) => {
              const otherDone = progress[other.key] === "done" || progress[other.key] === "skipped";
              return <li key={other.key} className={other.key === step.key ? "current" : otherDone ? "done" : ""} aria-current={other.key === step.key ? "step" : undefined}><span className="sr-only">{other.label}{otherDone ? " (done)" : ""}</span></li>;
            })}
          </ol>
        </div>
        <div className="setup-bar-actions">
          {searchButton}
          <form action={finishSetupLater}>
            <PendingButton className="setup-later" pendingLabel="Opening workspace…">Finish later</PendingButton>
          </form>
        </div>
      </header>

      <main className="setup-main">{children}</main>

      <footer className="setup-foot">
        <div className="setup-foot-inner">
          {before ? (
            <WorkspaceLink className="button" href={startHref(before, progress)}><Icon name="arrowLeft" size={16} />Back</WorkspaceLink>
          ) : <span />}
          {after ? (
            done ? (
              <WorkspaceLink className="button button-primary" href={startHref(after, progress)}>Next: {after.label}<Icon name="arrowRight" size={16} /></WorkspaceLink>
            ) : step.key === "business" ? (
              <span className="setup-hint">Finish this step to go on.</span>
            ) : (
              <WorkspaceLink className="button" href={after.href}>Skip this step<Icon name="arrowRight" size={16} /></WorkspaceLink>
            )
          ) : (
            <form action={finishSetupLater}>
              <PendingButton className={done ? "button button-primary" : "button"} pendingLabel="Finishing…">{done ? "Finish setup" : "Skip and finish"}<Icon name="arrowRight" size={16} /></PendingButton>
            </form>
          )}
        </div>
      </footer>
    </div>
  );
}
