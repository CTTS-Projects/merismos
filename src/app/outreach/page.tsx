import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { OutreachWorkspace } from "@/components/outreach-workspace";

export const metadata: Metadata = { title: "Outreach" };

export default function OutreachPage() {
  return (
    <div className="page outreach-page">
      <PageHeader
        eyebrow="Outreach · 3 active campaigns"
        title="Operate conversations, not volume."
        description="Every recipient passed fit, suppression, jurisdiction, sender-health, and budget policy before a message was queued."
        actions={<><button className="button"><Icon name="inbox" size={15} />Import contacts</button><button className="button button-primary"><Icon name="plus" size={15} />New campaign</button></>}
      />
      <OutreachWorkspace />
    </div>
  );
}
