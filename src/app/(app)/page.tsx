import type { Metadata } from "next";
import Link from "next/link";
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
  const claudeReady = integrationStatus().anthropic;

  return (
    <div className="page home-page">
      <PageHeader
        eyebrow="Home"
        title={done === 0 ? "Let’s get you set up." : next ? "Welcome back." : "You’re all set."}
        description={next ? "Six short steps, in order. Each one takes a few minutes, and nothing is ever sent to anyone without your OK." : "Every step is done. Run any of them again whenever something changes; your weekly summary keeps track."}
      />

      {!claudeReady ? (
        <div className="inline-notice" role="status">
          <Icon name="alert" size={15} />
          <span><strong>You&rsquo;re seeing examples.</strong> Add your Claude API key to <code>.env.local</code> and restart to get real results about your business.</span>
        </div>
      ) : null}

      {next ? (
        <section className="next-step card">
          <div>
            <p className="eyebrow">Next: step {next.number} of {STEPS.length}</p>
            <h2>{next.key === "business" && progress.business === "started" ? "Check your business profile and approve it" : next.title}</h2>
            <p>{next.why}</p>
            <span className="next-step-time"><Icon name="clock" size={14} />{next.time}</span>
          </div>
          <Link className="button button-primary button-large" href={startHref(next, progress[next.key])}>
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
                <span className="step-mark" aria-hidden="true">{state === "done" ? <Icon name="check" size={14} strokeWidth={2.4} /> : step.number}</span>
                <div>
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

      <section className="card soon-card">
        <div>
          <h2>Coming next: ads and email</h2>
          <p>Merismos will connect to Google, Meta, LinkedIn, TikTok, X and Microsoft ads, and run email outreach. It will always ask before changing or sending anything.</p>
        </div>
        <Link className="button" href="/ads">See what&rsquo;s coming</Link>
      </section>
    </div>
  );
}
