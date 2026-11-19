import type { Metadata } from "next";
import { PageHeader } from "@/components/primitives";
import { PlannerTool } from "@/components/research/planner-tool";

export const metadata: Metadata = { title: "Test planner" };

export default function PlannerPage() {
  return (
    <div className="page research-page">
      <PageHeader
        eyebrow="Test planner"
        title="Will this test tell you anything?"
        description="Work out the sample size before you start. If the traffic can't detect the change, it's better to know now than to call a winner by chance."
      />
      <PlannerTool />
    </div>
  );
}
