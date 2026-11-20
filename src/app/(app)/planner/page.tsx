import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { PlannerTool } from "@/components/research/planner-tool";

export const metadata: Metadata = { title: "Test calculator" };

export default function PlannerPage() {
  return (
    <div className="page research-page">
      <PageHeader icon="calculator"
        eyebrow="Test calculator"
        title="Is my test big enough?"
        description="Before you test two versions of something, check you'll have enough visitors to get a real answer."
      />
      <PlannerTool />
    </div>
  );
}
