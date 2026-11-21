"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "motion/react";
import { EASE } from "./reveal";
import { Frame, Screen, type ScreenId } from "./screens";

const STEPS: { id: ScreenId; kicker: string; title: string; body: string }[] = [
  { id: "business", kicker: "Learn", title: "It reads your business first.", body: "Paste your website. Merismos pulls out what you sell, who it's for and what you promise, each with the quote it came from. You approve the facts, and it never makes one up." },
  { id: "customers", kicker: "Listen", title: "It hears what customers actually say.", body: "Add reviews, call notes or support emails. Merismos sorts them into the reasons people buy and the reasons they don't, in their own words." },
  { id: "compare", kicker: "Compare", title: "It checks your rivals and AI answers.", body: "See who you're up against, and whether AI assistants mention you when buyers ask for a recommendation. Then what to change so they do." },
  { id: "ads", kicker: "Watch", title: "It watches your ads every day.", body: "Connect Facebook and Instagram. Merismos checks spend, leads and the real cost of a customer every day, and flags what's wasting money." },
  { id: "approve", kicker: "Approve", title: "You say yes. It does the work.", body: "Each fix is one button: pause a campaign, or move budget to your best one. Nothing happens until you agree, and every change is written down." },
  { id: "report", kicker: "Report", title: "Every Monday, one page.", body: "A short summary in plain words: what happened, what it cost and the one thing to do next. By email, Slack, Teams or Google Chat." },
];

export function Story() {
  const [active, setActive] = useState(0);
  const steps = useRef<(HTMLElement | null)[]>([]);

  // The step crossing the middle of the screen is the one on show.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-48% 0px -48% 0px" },
    );
    steps.current.forEach((element) => element && observer.observe(element));
    return () => observer.disconnect();
  }, []);

  const goTo = (index: number) => steps.current[index]?.scrollIntoView({ behavior: "smooth", block: "center" });
  const current = STEPS[active];

  return (
    <section id="how" className="lp-story">
      <div className="lp-wrap">
        <header className="lp-story-head">
          <p className="lp-kicker">How it works</p>
          <h2>From your website to your next move, in six steps.</h2>
          <p>Each step builds on the one before. Stop at any point and you still have something useful.</p>
        </header>
        <div className="lp-story-grid">
          <div className="lp-story-steps">
            {STEPS.map((step, index) => (
              <article
                key={step.id}
                ref={(element) => { steps.current[index] = element; }}
                data-index={index}
                className={`lp-step${index === active ? " is-active" : ""}`}
              >
                <p className="lp-step-kicker"><span>{String(index + 1).padStart(2, "0")}</span>{step.kicker}</p>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
                <div className="lp-step-screen" aria-hidden="true">
                  <WhenVisible><Frame screen={step.id}><Screen id={step.id} /></Frame></WhenVisible>
                </div>
              </article>
            ))}
          </div>

          <div className="lp-story-stage" aria-hidden="true">
            <div className="lp-stage-sticky">
              <Frame screen={current.id}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={current.id} className="lp-stage-screen" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.4, ease: EASE }}>
                    <Screen id={current.id} />
                  </motion.div>
                </AnimatePresence>
              </Frame>
              <ol className="lp-stage-progress">
                {STEPS.map((step, index) => (
                  <li key={step.id}>
                    <button type="button" tabIndex={-1} className={index === active ? "is-on" : index < active ? "is-done" : undefined} onClick={() => goTo(index)}>
                      <i /><span>{step.kicker}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** On phones each step shows its own screen, started when it scrolls into view. */
function WhenVisible({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.3 });
  return <div ref={ref} className="lp-when-visible">{seen ? children : null}</div>;
}
