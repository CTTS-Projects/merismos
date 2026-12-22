import type { IconName } from "@/components/icon";

/**
 * The guided path. The sidebar and the Home screen both follow these six
 * steps, so someone new always knows what to do next.
 */

export type StepKey = "business" | "customers" | "competitors" | "visibility" | "tracking" | "report";

export type Step = {
  key: StepKey;
  number: number;
  href: string;
  label: string;
  title: string;
  why: string;
  time: string;
  icon: IconName;
};

export const STEPS: Step[] = [
  { key: "business", number: 1, href: "/knowledge", label: "Business profile", title: "Tell us about your business", why: "We read your website, or a few answers from you if you don’t have one, and write a short profile of what you sell and who buys it. Everything else builds on this.", time: "About 1 minute", icon: "book" },
  { key: "customers", number: 2, href: "/customers", label: "Customers", title: "Learn what customers say", why: "Add reviews or notes from customers. See what they love, what annoys them, and lines you can use in ads.", time: "About 3 minutes", icon: "quote" },
  { key: "competitors", number: 3, href: "/competitors", label: "Competitors", title: "Compare your competitors", why: "See how your competitors sell themselves, and where you can stand out.", time: "About 2 minutes", icon: "crosshair" },
  { key: "visibility", number: 4, href: "/visibility", label: "AI search", title: "Check if AI recommends you", why: "Ask AI assistants the questions your buyers ask, and see whether they mention you.", time: "About 5 minutes", icon: "eye" },
  { key: "tracking", number: 5, href: "/tracking", label: "Website check", title: "Check your website tracking", why: "Make sure your website records visits and sign-ups correctly before you spend on ads.", time: "About 1 minute", icon: "activity" },
  { key: "report", number: 6, href: "/reports", label: "Weekly summary", title: "Get your weekly summary", why: "One short report on what changed and what to try next, sent by email, Slack, Teams or Google Chat.", time: "About 1 minute", icon: "fileText" },
];

/** skipped: doesn't apply, e.g. the website check for a business without a website. */
export type StepState = "todo" | "started" | "done" | "skipped";
export type Progress = Record<StepKey, StepState>;

export const EMPTY_PROGRESS: Progress = { business: "todo", customers: "todo", competitors: "todo", visibility: "todo", tracking: "todo", report: "todo" };

export function stepFor(pathname: string): Step | undefined {
  if (pathname === "/onboarding") return STEPS[0];
  return STEPS.find((step) => step.href === pathname);
}

export function nextStep(progress: Progress): Step | null {
  return STEPS.find((step) => progress[step.key] !== "done" && progress[step.key] !== "skipped") ?? null;
}
