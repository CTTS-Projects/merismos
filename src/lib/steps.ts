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
  { key: "business", number: 1, href: "/knowledge", label: "Business profile", title: "Tell us about your business", why: "Build a profile from your website or a few answers.", time: "About 1 minute", icon: "book" },
  { key: "customers", number: 2, href: "/customers", label: "Customers", title: "Learn what customers say", why: "Find reasons to buy and common complaints in your reviews.", time: "About 3 minutes", icon: "quote" },
  { key: "competitors", number: 3, href: "/competitors", label: "Competitors", title: "Compare your competitors", why: "Compare offers and find where you can stand out.", time: "About 2 minutes", icon: "crosshair" },
  { key: "visibility", number: 4, href: "/visibility", label: "AI search", title: "Check if AI recommends you", why: "See if assistants mention you in answers to buyers.", time: "About 5 minutes", icon: "eye" },
  { key: "tracking", number: 5, href: "/tracking", label: "Website check", title: "Check your website tracking", why: "Check whether your site counts visits and sign-ups.", time: "About 1 minute", icon: "activity" },
  { key: "report", number: 6, href: "/reports", label: "Weekly summary", title: "Get your weekly summary", why: "Get the week’s changes and one thing to try.", time: "About 1 minute", icon: "fileText" },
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
