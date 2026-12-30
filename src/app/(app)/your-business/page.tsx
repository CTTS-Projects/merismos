import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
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
      <div className="your-business-intro">
        <PageHeader title="Your business" icon="building" description="Review or rerun any setup step." />
        <Image className="your-business-photo" src={workspaceDesk} alt="" sizes="(max-width: 640px) 100vw, 270px" />
      </div>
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
              <Link className={next?.key === step.key ? "button button-primary" : "button"} href={startHref(step, progress)}>
                {state === "todo" ? "Start" : state === "started" ? "Continue" : "Open"}
                <Icon name="arrowRight" size={15} />
              </Link>
            </li>
          );
        })}
      </ol>
      <Link className="text-link" href="/business">Business settings and people<Icon name="arrowRight" size={14} /></Link>
    </div>
  );
}
