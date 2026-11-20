import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/logo";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { getProgress } from "@/lib/data/progress";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { nextStep, STEPS, type Step, type StepState } from "@/lib/steps";

export const metadata: Metadata = { title: "Home" };

/** Where a step's button goes: step 1 starts on the website reader until a profile exists. */
function startHref(step: Step, state: StepState): string {
  return step.key === "business" && state === "todo" ? "/onboarding" : step.href;
}

function buttonLabel(step: Step, state: StepState): string {
  if (state === "done") return "Open";
  if (step.key === "business" && state === "started") return "Review and approve";
  return "Start";
}

export default async function HomePage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  const progress = await getProgress(workspace?.id ?? null);
  const next = nextStep(progress);
  const done = STEPS.filter((step) => progress[step.key] === "done").length;
  const aiReady = integrationStatus().ai;

  return (
    <div className="page home-page">
      <PageHeader
        eyebrow="Home"
        title={done === 0 ? "Let’s get you set up." : next ? "Welcome back." : "You’re all set."}
        description={next ? "Six short steps, in order. Each one takes a few minutes, and nothing is ever sent to anyone without your OK." : "Every step is done. Run any of them again whenever something changes; your weekly summary keeps track."}
      />

      {!aiReady ? (
        <div className="inline-notice" role="status">
          <Icon name="alert" size={15} />
          <span><strong>You&rsquo;re seeing examples.</strong> Add your AI key (xAI or Anthropic) to <code>.env.local</code> and restart to get real results about your business.</span>
        </div>
      ) : null}

      {next ? (
        <section className="next-step brand-banner">
          <BrandMark className="banner-mark" />
          <div>
            <p className="eyebrow">Next: step {next.number} of {STEPS.length}</p>
            <h2>{next.key === "business" && progress.business === "started" ? "Check your business profile and approve it" : next.title}</h2>
            <p>{next.why}</p>
            <span className="next-step-time"><Icon name="clock" size={14} />{next.time}</span>
          </div>
          <Link className="button button-inverse button-large" href={startHref(next, progress[next.key])}>
            {buttonLabel(next, progress[next.key])}
            <Icon name="arrowRight" size={16} />
          </Link>
        </section>
      ) : null}

      <section className="card">
        <div className="card-header"><div><h2>Your steps</h2><p>{done} of {STEPS.length} done</p></div></div>
        <ol className="step-list">
          {STEPS.map((step) => {
            const state = progress[step.key];
            return (
              <li key={step.key} className={state === "done" ? "done" : next?.key === step.key ? "current" : ""}>
                <span className="icon-tile" aria-hidden="true">
                  <Icon name={step.icon} size={21} />
                  {state === "done" ? <span className="tile-check"><Icon name="check" size={11} strokeWidth={3} /></span> : null}
                </span>
                <div>
                  <span className="step-number">Step {step.number}</span>
                  <strong>{step.title}</strong>
                  <p>{step.why}</p>
                </div>
                <span className="step-status">{state === "done" ? "Done" : state === "started" ? "Waiting for you" : step.time}</span>
                <Link className={next?.key === step.key ? "button button-primary button-small" : "button button-small"} href={startHref(step, state)}>
                  {buttonLabel(step, state)}
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="card feature-card">
        <span className="icon-tile solid" aria-hidden="true"><Icon name="megaphone" size={21} /></span>
        <div>
          <h2>Your ads</h2>
          <p>Connect Facebook and Instagram ads to see what each campaign costs and brings in, get plain-English fixes, and new ad ideas. Nothing changes until you approve it.</p>
        </div>
        <Link className="button button-primary" href="/ads">Open ads<Icon name="arrowRight" size={16} /></Link>
      </section>
    </div>
  );
}
