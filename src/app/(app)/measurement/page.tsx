import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { MeasurementDashboard } from "@/components/measurement-dashboard";

export const metadata: Metadata = { title: "Measurement" };

export default function MeasurementPage() {
  return (
    <div className="page measurement-page">
      <PageHeader
        eyebrow="Measurement · data current 9 min ago"
        title="Separate activity from business effect."
        description="Delivery, funnel, and causal results remain separate so a platform claim never masquerades as revenue Merismos actually helped create."
        actions={<><button className="button"><Icon name="settings" size={15} />Metric definitions</button><button className="button button-primary"><Icon name="plus" size={15} />Create report</button></>}
      />
      <MeasurementDashboard />
    </div>
  );
}
