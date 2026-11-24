import { sampleAdsCheck } from "@/lib/ads/samples";
import { sampleCompetitors, sampleCustomers, sampleVisibility } from "@/lib/research/samples";
import type { GrowthData } from "./gather";
import { sampleContent, sampleDaily, samplePlan } from "./samples";

/** Everything Home needs, made up, for Example mode. */
export function sampleGrowth(): GrowthData {
  return {
    company: "Example Co",
    domain: "example.com",
    summary: "Invoicing software that chases late payments automatically for small agencies.",
    buyer: "Owner or finance lead at an agency with 5-50 staff",
    segments: ["Design agencies with 10-50 staff", "IT consultancies billing monthly"],
    approvedClaims: ["Sends payment reminders automatically", "Plans start at $29 a month"],
    neverClaim: ["Guaranteed payment", "Legal or tax advice"],
    profileApproved: true,
    customers: sampleCustomers(),
    competitors: sampleCompetitors(),
    visibility: sampleVisibility(),
    tracking: null,
    ads: [{ ...sampleAdsCheck(), daily: sampleDaily() }],
    content: sampleContent(),
    plan: samplePlan(),
  };
}
