import * as z from "zod/v4";
import { generate, type Usage } from "@/lib/ai";
import { evidence, type PlanInputs } from "./readiness.ts";
import type { BestSellerPlan } from "./types";

export { readiness, type PlanInputs } from "./readiness.ts";

/**
 * How to become the product people pick. A readiness checklist (plain rules
 * over what's been done) and a plan the AI writes from every piece of
 * evidence Merismos holds: approved facts, customers' words, competitors'
 * gaps, AI search results, ad results and what's trending.
 */

const PlanSchema = z.object({
  promise: z.object({ line: z.string().describe("One sentence a buyer would repeat, under 15 words"), why: z.string() }),
  bestCustomers: z.object({ who: z.string(), why: z.string().describe("Cite the evidence") }),
  offer: z.array(z.object({ idea: z.string(), why: z.string() })).describe("Three ideas to test that make the offer easier to say yes to"),
  proof: z.array(z.object({ what: z.string(), source: z.string().describe("Which approved fact or customer quote it comes from") })).describe("Three to five pieces of proof to show, only from approved facts or customer words"),
  objections: z.array(z.object({ objection: z.string(), answer: z.string() })).describe("Three to five, from customer complaints where possible"),
  channels: z.array(z.object({ channel: z.string(), why: z.string().describe("Cite ad results, AI search or trends"), nextStep: z.string() })).describe("Three channels, best first"),
  pricing: z.array(z.object({ idea: z.string(), why: z.string() })).describe("Two or three pricing or packaging ideas to test"),
  thisWeek: z.array(z.object({ action: z.string(), why: z.string(), where: z.string().describe("The Merismos screen to do it on: Your business, Customers, Competitors, AI search, Website check, Ads, Content or Weekly summary") })).describe("Exactly three actions, most valuable first"),
});

const SYSTEM = `You are a plain-spoken commercial adviser to a small business owner with no marketing background. Using only the evidence given, write a plan to make their product the one buyers pick. Every point must rest on the evidence and say which part. Offer and pricing points are ideas to test, never promises. State as fact only what's in the approved facts. No hype words, no jargon, no made-up numbers or customers.`;

export async function writePlan(inputs: PlanInputs): Promise<{ plan: Omit<BestSellerPlan, "mode" | "createdAt" | "saved">; usage: Usage }> {
  const { text, basedOn } = evidence(inputs);
  const { data, usage } = await generate({ schema: PlanSchema, name: "best_seller_plan", system: SYSTEM, prompt: `${text}\n\nWrite the plan.`, effort: "medium", maxTokens: 6000 });
  return {
    plan: {
      company: inputs.company,
      promise: data.promise,
      bestCustomers: data.bestCustomers,
      offer: data.offer.slice(0, 4),
      proof: data.proof.slice(0, 5),
      objections: data.objections.slice(0, 5),
      channels: data.channels.slice(0, 3),
      pricing: data.pricing.slice(0, 3),
      thisWeek: data.thisWeek.slice(0, 3),
      basedOn,
    },
    usage,
  };
}
