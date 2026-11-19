import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { GovernanceConsole } from "@/components/governance-console";

export const metadata: Metadata = { title: "Governance" };

export default function GovernancePage() {
  return (
    <div className="page governance-page">
      <PageHeader
        eyebrow="Governance · policy v0.8"
        title="Autonomy should be earned, not assumed."
        description="Decide exactly what Merismos may observe, draft, send, publish, or spend. Hard safety controls cannot be bypassed by an agent instruction."
        actions={<button className="button"><Icon name="book" size={15} />View audit log</button>}
      />
      <GovernanceConsole />
    </div>
  );
}
