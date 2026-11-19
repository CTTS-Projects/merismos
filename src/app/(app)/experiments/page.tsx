import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { ExperimentWorkspace } from "@/components/experiment-workspace";

export const metadata: Metadata = { title: "Experiments" };

export default function ExperimentsPage() {
  return (
    <div className="page experiments-page">
      <PageHeader
        eyebrow="Experiment registry · 4 active"
        title="Make every move teach the next one."
        description="Each campaign begins with a hypothesis, a decision rule, and a record of what happened—even when the answer is no."
        actions={<><button className="button"><Icon name="calendar" size={15} />Decision calendar</button><button className="button button-primary"><Icon name="plus" size={15} />New experiment</button></>}
      />
      <ExperimentWorkspace />
    </div>
  );
}
