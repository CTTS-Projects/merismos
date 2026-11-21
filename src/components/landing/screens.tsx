"use client";

import { useEffect, useState } from "react";
import { animate, motion, useReducedMotion, type Variants } from "motion/react";
import { BookOpenText, Check, Crosshair, Eye, FileText, Globe2, House, Megaphone, MousePointer2, Quote } from "lucide-react";
import { BrandMark } from "@/components/logo";
import { EASE } from "./reveal";

/** Miniature, animated versions of the real Merismos screens, with example data. */

export type ScreenId = "business" | "customers" | "compare" | "ads" | "approve" | "report";

const NAV = [House, BookOpenText, Quote, Crosshair, Eye, Megaphone, FileText];
const NAV_FOR: Record<ScreenId, number> = { business: 1, customers: 2, compare: 4, ads: 5, approve: 5, report: 6 };
const PATH_FOR: Record<ScreenId, string> = { business: "knowledge", customers: "customers", compare: "visibility", ads: "ads", approve: "ads", report: "reports" };

const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.11, delayChildren: 0.12 } } };
const item: Variants = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } } };
const bar: Variants = { hidden: { scaleX: 0 }, show: { scaleX: 1, transition: { duration: 0.9, ease: EASE } } };

export function Frame({ screen, children }: { screen: ScreenId; children: React.ReactNode }) {
  return (
    <div className="lp-frame">
      <div className="lp-frame-bar">
        <BrandMark className="lp-frame-mark" />
        <span className="lp-frame-url">merismos.io/<b>{PATH_FOR[screen]}</b></span>
        <span className="lp-frame-tag">Example</span>
      </div>
      <div className="lp-frame-body">
        <div className="lp-frame-nav">
          {NAV.map((Icon, index) => (
            <span key={index} className={index === NAV_FOR[screen] ? "is-on" : undefined}><Icon size={15} strokeWidth={1.9} /></span>
          ))}
        </div>
        <div className="lp-frame-main">{children}</div>
      </div>
    </div>
  );
}

export function Screen({ id }: { id: ScreenId }) {
  switch (id) {
    case "business": return <BusinessScreen />;
    case "customers": return <CustomersScreen />;
    case "compare": return <CompareScreen />;
    case "ads": return <AdsScreen />;
    case "approve": return <ApproveScreen />;
    case "report": return <ReportScreen />;
  }
}

function Head({ title, meta }: { title: string; meta?: React.ReactNode }) {
  return (
    <motion.div variants={item} className="lp-s-head">
      <h4>{title}</h4>
      {meta ? <span>{meta}</span> : null}
    </motion.div>
  );
}

function useTyped(text: string, startDelay = 350, speed = 55): string {
  const reduce = useReducedMotion();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (reduce) {
      setCount(text.length);
      return;
    }
    let shown = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      shown += 1;
      setCount(shown);
      if (shown < text.length) timer = setTimeout(tick, speed);
    };
    timer = setTimeout(tick, startDelay);
    return () => clearTimeout(timer);
  }, [text, startDelay, speed, reduce]);
  return text.slice(0, count);
}

function useLater(ms: number): boolean {
  const reduce = useReducedMotion();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (reduce) {
      setDone(true);
      return;
    }
    const timer = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(timer);
  }, [ms, reduce]);
  return done;
}

function CountUp({ to, format }: { to: number; format: (value: number) => string }) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reduce) {
      setValue(to);
      return;
    }
    const controls = animate(0, to, { duration: 1.2, delay: 0.25, ease: EASE, onUpdate: setValue });
    return () => controls.stop();
  }, [to, reduce]);
  return <>{format(value)}</>;
}

const dollars = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;
const whole = (value: number) => String(Math.round(value));

/* 1. Learn ----------------------------------------------------------------- */

const FACTS = [
  { text: "Small-batch roasting every Tuesday", quote: "we roast in small batches every Tuesday", source: "/about" },
  { text: "Free delivery on orders over $40", quote: "delivery is free over $40", source: "/shipping" },
  { text: "Office plans for teams of 5 to 50", quote: "plans for teams of 5–50", source: "/office" },
];

function BusinessScreen() {
  const url = useTyped("harbourcoffee.co");
  const approved = useLater(2700);
  return (
    <motion.div className="lp-s" variants={list} initial="hidden" animate="show">
      <Head title="Your business" meta={approved ? "12 facts approved" : "11 facts approved"} />
      <motion.div variants={item} className="lp-s-url">
        <Globe2 size={14} />
        <span>{url}<i className="lp-caret" /></span>
        <b>Read site</b>
      </motion.div>
      {FACTS.map((fact, index) => {
        const on = index < 2 || approved;
        return (
          <motion.div variants={item} className="lp-s-fact" key={fact.text}>
            <div>
              <p>{fact.text}</p>
              <small>“{fact.quote}” · {fact.source}</small>
            </div>
            <span className={`lp-pill${on ? " is-on" : ""}`}>{on ? <><Check size={12} strokeWidth={2.5} /> Approved</> : "Check this"}</span>
          </motion.div>
        );
      })}
    </motion.div>
  );
}

/* 2. Listen ---------------------------------------------------------------- */

const THEMES = [
  { label: "Tastes fresher", count: 18 },
  { label: "Arrives fast", count: 11 },
  { label: "Easy to pause or skip", count: 7 },
  { label: "Feels pricey", count: 5, against: true },
];

function CustomersScreen() {
  return (
    <motion.div className="lp-s" variants={list} initial="hidden" animate="show">
      <Head title="What customers say" meta="64 reviews · 12 calls" />
      <div className="lp-s-themes">
        {THEMES.map((theme) => (
          <motion.div variants={item} key={theme.label} className={`lp-s-theme${theme.against ? " is-against" : ""}`}>
            <span>{theme.label}</span>
            <div className="lp-s-track"><motion.i variants={bar} style={{ width: `${(theme.count / 18) * 100}%` }} /></div>
            <b>{theme.count}</b>
          </motion.div>
        ))}
      </div>
      <motion.blockquote variants={item} className="lp-s-quote">
        <Quote size={16} />
        <p>It turns up two days after roasting. You can taste the difference.</p>
        <small>From a customer review · used 9 times as a reason to buy</small>
      </motion.blockquote>
    </motion.div>
  );
}

/* 3. Compare --------------------------------------------------------------- */

const ANSWERS = [
  { label: "Answer 1", text: "Recommends you", on: true },
  { label: "Answer 2", text: "Recommends Bean & Co", on: false },
  { label: "Answer 3", text: "Recommends you and Daily Grind", on: true },
];

function CompareScreen() {
  return (
    <motion.div className="lp-s" variants={list} initial="hidden" animate="show">
      <Head title="When buyers ask AI" meta="3 answers checked" />
      <motion.div variants={item} className="lp-s-question">“Which coffee subscription is best for an office?”</motion.div>
      {ANSWERS.map((answer) => (
        <motion.div variants={item} key={answer.label} className={`lp-s-answer${answer.on ? " is-on" : ""}`}>
          <small>{answer.label}</small>
          <span>{answer.text}</span>
          <b>{answer.on ? <Check size={14} strokeWidth={2.5} /> : "–"}</b>
        </motion.div>
      ))}
      <motion.div variants={item} className="lp-s-meter">
        <div><b>You&rsquo;re in 2 of 3 answers</b><small>Bean &amp; Co is in 3 of 3</small></div>
        <div className="lp-s-segments"><i className="is-on" /><i className="is-on" /><i /></div>
      </motion.div>
      <motion.p variants={item} className="lp-s-next">Next: put prices on your office plan page. Two answers said they couldn&rsquo;t find them.</motion.p>
    </motion.div>
  );
}

/* 4. Watch ----------------------------------------------------------------- */

const FIXES = [
  { tone: "urgent", tag: "Fix now", title: "Spending money with no leads", detail: "Summer promo · $310 in 14 days", action: "Pause" },
  { tone: "medium", tag: "Worth a look", title: "The same people keep seeing it", detail: "Retargeting · seen 5.2 times each", action: "New ads" },
  { tone: "good", tag: "Working", title: "Your best campaign", detail: "Office plans · $18 per lead", action: "Give it more" },
];

function AdsScreen() {
  return (
    <motion.div className="lp-s" variants={list} initial="hidden" animate="show">
      <Head title="Facebook and Instagram ads" meta="Last 30 days" />
      <motion.div variants={item} className="lp-s-numbers">
        <div><small>Spent</small><b><CountUp to={1240} format={dollars} /></b></div>
        <div><small>Leads</small><b><CountUp to={46} format={whole} /></b></div>
        <div><small>Per lead</small><b><CountUp to={27} format={dollars} /></b></div>
        <div><small>Per customer</small><b><CountUp to={96} format={dollars} /></b></div>
      </motion.div>
      <motion.p variants={item} className="lp-s-label">What to fix</motion.p>
      {FIXES.map((fix) => (
        <motion.div variants={item} key={fix.title} className={`lp-s-fix is-${fix.tone}`}>
          <span className="lp-s-fix-tag">{fix.tag}</span>
          <div><p>{fix.title}</p><small>{fix.detail}</small></div>
          <b>{fix.action}</b>
        </motion.div>
      ))}
    </motion.div>
  );
}

/* 5. Approve --------------------------------------------------------------- */

function ApproveScreen() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (reduce) {
      setPhase(3);
      return;
    }
    const steps: [number, number][] = [[1, 900], [2, 1700], [3, 2050], [0, 6200]];
    let timers: ReturnType<typeof setTimeout>[] = [];
    const run = () => {
      timers = steps.map(([next, at]) => setTimeout(() => {
        setPhase(next);
        if (next === 0) run();
      }, at));
    };
    run();
    return () => timers.forEach(clearTimeout);
  }, [reduce]);

  const done = phase === 3;
  return (
    <motion.div className="lp-s" variants={list} initial="hidden" animate="show">
      <Head title="Waiting for your yes" meta="1 change" />
      <motion.div variants={item} className={`lp-s-confirm${done ? " is-done" : ""}`}>
        {done ? (
          <motion.div key="done" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="lp-s-done">
            <span className="lp-s-done-icon"><Check size={18} strokeWidth={2.6} /></span>
            <div><p>Done. “Summer promo” is paused.</p><small>Turn it back on any time from the Ads screen.</small></div>
          </motion.div>
        ) : (
          <>
            <p className="lp-s-confirm-title">Pause “Summer promo”?</p>
            <p className="lp-s-confirm-body">It spent $310 in the last 14 days and brought no leads.</p>
            <div className="lp-s-confirm-actions">
              <span className={`lp-s-yes${phase === 2 ? " is-pressed" : ""}`}>Yes, do it</span>
              <span className="lp-s-cancel">Cancel</span>
              <motion.span className="lp-s-cursor" initial={false} animate={phase === 0 ? { x: 190, y: 46, opacity: 0.0 } : { x: 54, y: 16, opacity: 1 }} transition={{ duration: 0.75, ease: EASE }}>
                <MousePointer2 size={20} strokeWidth={1.6} />
              </motion.span>
            </div>
          </>
        )}
      </motion.div>
      <motion.div variants={item} className="lp-s-history">
        <p className="lp-s-label">History</p>
        <div className={`lp-s-history-row${done ? " is-new" : ""}`}><span>{done ? "Just now" : "Mon 09:12"}</span><p>{done ? "You paused Summer promo" : "You raised Office plans to $28 a day"}</p></div>
        <div className="lp-s-history-row"><span>Thu 17:40</span><p>You turned on Office plans</p></div>
      </motion.div>
      <motion.p variants={item} className="lp-s-small">Budgets can only move by half at a time. Every change is recorded.</motion.p>
    </motion.div>
  );
}

/* 6. Report ---------------------------------------------------------------- */

function ReportScreen() {
  return (
    <motion.div className="lp-s" variants={list} initial="hidden" animate="show">
      <motion.div variants={item} className="lp-s-mail">
        <div className="lp-s-mail-head">
          <BrandMark className="lp-s-mail-mark" />
          <div><b>Merismos</b><small>Your Monday summary · 8:00</small></div>
        </div>
        <h5>Leads are up 18%, and each one cost less.</h5>
        <ul>
          <li>46 leads from $1,240 of ads, up from 39 the week before.</li>
          <li>You paused Summer promo, which saves about $22 a day.</li>
          <li>Customers mention fast delivery most. Your ads don&rsquo;t yet.</li>
        </ul>
        <div className="lp-s-mail-next"><small>Do this next</small><p>Add three customer reviews to your homepage.</p></div>
      </motion.div>
      <motion.div variants={item} className="lp-s-sent">
        <small>Sent to</small>
        {["Email", "Slack", "Teams", "Google Chat"].map((name) => <span key={name}>{name}</span>)}
      </motion.div>
    </motion.div>
  );
}
