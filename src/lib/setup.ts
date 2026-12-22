import { nextStep, STEPS, type Progress, type Step } from "./steps.ts";

/**
 * Setup comes first: until a business has finished (or put off) the six
 * steps, those pages show one at a time with no menu. "Finish later" is
 * remembered per business in a cookie.
 */

export const SETUP_LATER_COOKIE = "merismos_setup_later";
/** The key used when there's no business yet (just signed up, or the example). */
export const NO_BUSINESS = "none";
const MAX_REMEMBERED = 20;

export function laterList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw.split(".").filter((id) => /^[A-Za-z0-9-]{1,64}$/.test(id)).slice(-MAX_REMEMBERED);
}

export function withLater(raw: string | undefined, id: string): string {
  return [...laterList(raw).filter((entry) => entry !== id), id].slice(-MAX_REMEMBERED).join(".");
}

export function setupActive(progress: Progress, later: string[], businessId: string | null): boolean {
  return nextStep(progress) !== null && !later.includes(businessId ?? NO_BUSINESS);
}

/** The pages shown in setup mode, in order. Step 1 starts on /onboarding. */
export function setupStepFor(pathname: string): Step | null {
  if (pathname === "/onboarding") return STEPS[0];
  return STEPS.find((step) => step.href === pathname) ?? null;
}

/** The step before, passing over any that don't apply (the website check without a website). */
export function stepBefore(step: Step, progress: Progress): Step | null {
  return [...STEPS.slice(0, step.number - 1)].reverse().find((other) => progress[other.key] !== "skipped") ?? null;
}

export function stepAfter(step: Step, progress: Progress): Step | null {
  return STEPS.slice(step.number).find((other) => progress[other.key] !== "skipped") ?? null;
}

/** Where a step's button goes: step 1 starts on the website reader until a profile exists. */
export function startHref(step: Step, progress: Progress): string {
  return step.key === "business" && progress.business === "todo" ? "/onboarding" : step.href;
}
