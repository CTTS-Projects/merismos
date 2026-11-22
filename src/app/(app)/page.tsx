import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/logo";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { getProgress } from "@/lib/data/progress";
import { getViewer } from "@/lib/data/viewer";
import { nextStep, STEPS, type Step, type StepState } from "@/lib/steps";

export const metadata: Metadata = { title: "Home" };

/** Where a step's button goes: step 1 starts on the website reader until a profile exists. */
function startHref(step: Step, state: StepState): string {
  return step.key === "business" && state === "todo" ? "/onboarding" : step.href;
}

export default async function HomePage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const progress = await getProgress(workspace?.id ?? null);
  const next = nextStep(progress);
  const done = STEPS.filter((step) => progress[step.key] === "done").length;

  return (
    <div className="page home-page">
      <PageHeader title={next ? "Your next step" : "All done"} description={next ? `${done} of ${STEPS.length} done.` : "Run any step again when something changes."} />

      {next ? (
        <section className="next-step brand-banner">
          <BrandMark className="banner-mark" />
          <div>
            <p className="next-step-count">Step {next.number} of {STEPS.length}</p>
            <h2>{next.key === "business" && progress.business === "started" ? "Check your business profile" : next.title}</h2>
            <p>{next.why}</p>
          </div>
          <Link className="button button-inverse button-large" href={startHref(next, progress[next.key])}>
            {next.key === "business" && progress.business === "started" ? "Review" : "Start"}
            <Icon name="arrowRight" size={16} />
          </Link>
        </section>
      ) : null}

      <nav className="card home-steps" aria-label="All steps">
        {STEPS.map((step) => {
          const state = progress[step.key];
          const isNext = next?.key === step.key;
          return (
            <Link key={step.key} href={startHref(step, state)} className={`home-step${state === "done" ? " done" : ""}${isNext ? " current" : ""}`}>
              <Icon name={step.icon} size={19} />
              <span>{step.label}</span>
              {state === "done" ? (
                <span className="home-step-state"><Icon name="check" size={15} strokeWidth={2.4} />Done</span>
              ) : isNext ? (
                <span className="home-step-state">Next</span>
              ) : null}
              <Icon name="chevronRight" size={16} />
            </Link>
          );
        })}
        <Link href="/ads" className="home-step">
          <Icon name="megaphone" size={19} />
          <span>Ads</span>
          <Icon name="chevronRight" size={16} />
        </Link>
      </nav>
    </div>
  );
}
