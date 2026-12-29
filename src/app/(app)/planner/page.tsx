import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { PlannerTool } from "@/components/research/planner-tool";

export const metadata: Metadata = { title: "Test calculator" };

export default function PlannerPage() {
  return (
    <div className="page research-page">
      <PageHeader
        title="Test calculator"
        icon="calculator"
        description="Estimate how many visitors your A/B test needs."
      />
      <PlannerTool />
    </div>
  );
}
