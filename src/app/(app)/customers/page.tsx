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
        title="Customers"
        icon="quote"
        artwork={{ src: "/workspace/customer-notes.webp", width: 500, height: 269 }}
      />
      <CustomerResearchTool initial={run?.result ?? null} live={integrationStatus().ai} />
    </div>
  );
}
