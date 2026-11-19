import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { CustomerResearchTool } from "@/components/research/customer-research";
import { latestRun } from "@/lib/data/research-store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import type { CustomerResearch } from "@/lib/research/types";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage() {
  const viewer = await getViewer();
  const run = viewer.mode === "live" && viewer.workspace ? await latestRun<CustomerResearch>(viewer.workspace.id, "customers") : null;
  return (
    <div className="page research-page">
      <PageHeader
        eyebrow="Customer research"
        title="What customers actually say."
        description="Copywriters guess why people buy. This reads what customers wrote and finds the complaints and reasons they mention most, in their own words. The hooks feed every ad and email Merismos drafts."
      />
      <CustomerResearchTool initial={run?.result ?? null} live={integrationStatus().anthropic} />
    </div>
  );
}
