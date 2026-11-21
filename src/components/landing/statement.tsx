"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";

// The sentence lights up word by word as it scrolls past; the key phrase turns cobalt.
// With reduced motion the stylesheet shows every word at full strength.
const PARTS: { text: string; key?: boolean }[] = [
  { text: "Most businesses pay for ads without knowing which ones bring customers. Agencies cost too much. Dashboards say too little. Merismos gives you" },
  { text: "one clear next step", key: true },
  { text: "every week, with the proof behind it." },
];
const WORDS = PARTS.flatMap((part) => part.text.split(" ").map((word) => ({ word, key: Boolean(part.key) })));

export function Statement() {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });

  return (
    <section className="lp-statement">
      <div className="lp-wrap">
        <p ref={ref} className="lp-statement-text">
          {WORDS.map((entry, index) => (
            <Word key={index} progress={scrollYProgress} range={[index / WORDS.length, (index + 1) / WORDS.length]} highlight={entry.key}>
              {entry.word}
            </Word>
          ))}
        </p>
      </div>
    </section>
  );
}

function Word({ children, progress, range, highlight }: { children: string; progress: MotionValue<number>; range: [number, number]; highlight: boolean }) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  return (
    <>
      <motion.span className={highlight ? "is-key" : undefined} style={{ opacity }}>{children}</motion.span>{" "}
    </>
  );
}
