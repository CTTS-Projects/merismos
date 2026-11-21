"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { EASE } from "./reveal";

/**
 * The hero draws the Merismos mark out of small squares: the ink body is the
 * business, the cobalt share is the next move. On the 24-unit grid of the logo
 * the body is the L from (3,3) to (21,21) without the top-right notch, and the
 * share is the 5×5 square at (16,3).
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
  "Add three customer reviews to your homepage.",
  "Answer the question buyers ask AI about you.",
];

export function Hero({ signupOpen }: { signupOpen: boolean }) {
  const ref = useRef<HTMLElement>(null);
  // Scroll effects; with reduced motion the stylesheet holds everything still.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const shareX = useTransform(scrollYProgress, [0, 1], [0, 2.6]);
  const shareY = useTransform(scrollYProgress, [0, 1], [0, -2.6]);
  const stageY = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const copyY = useTransform(scrollYProgress, [0, 1], [0, -60]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0.15]);

  const [move, setMove] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setMove((index) => (index + 1) % NEXT_MOVES.length), 3400);
    return () => clearInterval(timer);
  }, []);

  return (
    <section ref={ref} className="lp-hero">
      <div className="lp-wrap lp-hero-grid">
        <motion.div className="lp-hero-copy" style={{ y: copyY, opacity: copyOpacity }}>
          <motion.p className="lp-eyebrow" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
            <span aria-hidden="true" /> Marketing with the evidence attached
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.08, ease: EASE }}>
            Grow on evidence, <em>not guesswork.</em>
          </motion.h1>
          <motion.p className="lp-lead" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.18, ease: EASE }}>
            Merismos reads your website, listens to your customers and checks your ads every day. Then it tells you, in plain words, the one thing to do next. Nothing changes until you say yes.
          </motion.p>
          <motion.div className="lp-actions" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.28, ease: EASE }}>
            <a className="lp-button lp-button-primary" href="#access">{signupOpen ? "Get started" : "Get early access"}</a>
            <a className="lp-button lp-button-ghost" href="#how">See how it works</a>
          </motion.div>
          <motion.p className="lp-hero-note" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.45 }}>
            Works with Facebook and Instagram ads and HubSpot today. Google, LinkedIn, TikTok, X and Microsoft are next.
          </motion.p>
        </motion.div>

        <div className="lp-hero-visual" aria-hidden="true">
          <motion.div className="lp-mark-stage" style={{ y: stageY }}>
            <svg className="lp-mark-svg" viewBox="2 2 20 20">
              <g className="lp-cells lp-cells-body">
                {BODY.map((cell) => (
                  <rect key={`${cell.x}-${cell.y}`} x={cell.x + 0.05} y={cell.y + 0.05} width={0.9} height={0.9} style={{ animationDelay: `${cell.delay}ms` }} />
                ))}
              </g>
              {/* Once the squares are in, the solid mark settles over them. */}
              <path className="lp-mark-solid lp-mark-solid-body" d="M3 3h11v7h7v11H3V3Z" />
              <motion.g className="lp-cells lp-cells-share" style={{ x: shareX, y: shareY }}>
                {SHARE.map((cell) => (
                  <rect key={`${cell.x}-${cell.y}`} x={cell.x + 0.05} y={cell.y + 0.05} width={0.9} height={0.9} style={{ animationDelay: `${cell.delay}ms` }} />
                ))}
                <rect className="lp-mark-solid lp-mark-solid-share" x={16} y={3} width={5} height={5} />
              </motion.g>
            </svg>
            <span className="lp-mark-label lp-mark-label-body">Your business</span>
            <div className="lp-mark-label lp-mark-label-share">
              <small>Next move →</small>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={move} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: EASE }}>
                  {NEXT_MOVES[move]}
                </motion.span>
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
