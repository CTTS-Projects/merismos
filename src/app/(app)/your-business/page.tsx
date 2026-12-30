import type { Metadata } from "next";
import Image from "next/image";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { WorkspaceLink } from "@/components/workspace-link";
import { getProgress } from "@/lib/data/progress";
import { getViewer } from "@/lib/data/viewer";
import { startHref } from "@/lib/setup";
import { nextStep, STEPS, type StepState } from "@/lib/steps";
import workspaceDesk from "./workspace-desk.webp";

export const metadata: Metadata = { title: "Your business" };

const STATE_WORDS: Record<StepState, string> = { done: "Done", started: "Started", todo: "Not yet", skipped: "Doesn't apply" };

/** The six setup steps in one place, each one open to redo, plus the business's settings. */
export default async function YourBusinessPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const progress = await getProgress(workspace?.id ?? null);
  const next = nextStep(progress);

  return (
    <div className="page your-business-page">
      <PageHeader title="Your business" icon="building" description="Review or rerun any setup step." />
      <div className="your-business-grid">
        <ol className="business-steps">
          {STEPS.map((step) => {
            const state = progress[step.key];
            return (
              <li key={step.key} className={`card business-step state-${state}`}>
                <span className="business-step-icon" aria-hidden="true"><Icon name={state === "done" ? "check" : step.icon} size={18} /></span>
                <div>
                  <h2>{step.label}</h2>
                  <p>{step.why}</p>
                </div>
                <span className="business-step-state">{STATE_WORDS[state]}</span>
                {/* Red only for the one to do first. */}
                <WorkspaceLink className={next?.key === step.key ? "button button-primary" : "button"} href={startHref(step, progress)}>
                  {state === "todo" ? "Start" : state === "started" ? "Continue" : "Open"}
                  <Icon name="arrowRight" size={15} />
                </WorkspaceLink>
              </li>
            );
          })}
        </ol>
        <div className="your-business-photo">
          <Image src={workspaceDesk} alt="" fill sizes="(min-width: 1200px) 50vw, 100vw" />
        </div>
      </div>
      <WorkspaceLink className="text-link" href="/business">Business settings and people<Icon name="arrowRight" size={14} /></WorkspaceLink>
    </div>
  );
}
