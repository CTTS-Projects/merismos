"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AccessForm } from "./access-form";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * The mark is drawn from small squares: the ink body is the business, the
 * accent share is the next move. On the logo's 24-unit grid the body is the L
 * from (3,3) to (21,21) without the top-right notch; the share is the 5×5
 * square at (16,3).
 */
type Cell = { x: number; y: number; delay: number };
const BODY: Cell[] = [];
const SHARE: Cell[] = [];
for (let y = 3; y < 21; y += 1) {
  for (let x = 3; x < 21; x += 1) {
    if (y >= 10 || x < 14) BODY.push({ x, y, delay: (x - 3 + (20 - y)) * 22 });
    else if (x >= 16 && y < 8) SHARE.push({ x, y, delay: 860 + (x - 16 + (7 - y)) * 45 });
  }
}

const NEXT_MOVES = [
  "Pause “Summer promo”. It spent $310 and brought no leads.",
  "Move $14 a day to your best campaign.",
  "Put three customer reviews on your homepage.",
  "Answer the question buyers ask AI about you.",
];

export function Hero({ signupOpen }: { signupOpen: boolean }) {
  const [move, setMove] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setMove((index) => (index + 1) % NEXT_MOVES.length), 3400);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className="lp-hero lp-wrap">
      <div className="lp-hero-copy">
        <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE }}>
          Know your next <em>marketing move.</em>
        </motion.h1>
        <motion.p className="lp-lead" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.1, ease: EASE }}>
          Merismos reads your website, customers and ads, then tells you the one thing to do next. Nothing changes until you say yes.
        </motion.p>
        <motion.div className="lp-cta" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2, ease: EASE }}>
          {signupOpen ? (
            <Link className="lp-button lp-button-primary" href="/login">Get started</Link>
          ) : (
            <AccessForm />
          )}
        </motion.div>
      </div>

      <div className="lp-mark-stage" aria-hidden="true">
        <svg className="lp-mark-svg" viewBox="2 2 20 20">
          <g className="lp-cells lp-cells-body">
            {BODY.map((cell) => (
              <rect key={`${cell.x}-${cell.y}`} x={cell.x + 0.05} y={cell.y + 0.05} width={0.9} height={0.9} style={{ animationDelay: `${cell.delay}ms` }} />
            ))}
          </g>
          {/* Once the squares are in, the solid mark settles over them. */}
          <path className="lp-mark-solid lp-mark-solid-body" d="M3 3h11v7h7v11H3V3Z" />
          <g className="lp-cells lp-cells-share">
            {SHARE.map((cell) => (
              <rect key={`${cell.x}-${cell.y}`} x={cell.x + 0.05} y={cell.y + 0.05} width={0.9} height={0.9} style={{ animationDelay: `${cell.delay}ms` }} />
            ))}
            <rect className="lp-mark-solid lp-mark-solid-share" x={16} y={3} width={5} height={5} />
          </g>
        </svg>
        <span className="lp-mark-label lp-mark-label-body">Your business</span>
        <div className="lp-mark-label lp-mark-label-share">
          <small>Next move</small>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={move} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: EASE }}>
              {NEXT_MOVES[move]}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
