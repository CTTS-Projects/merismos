import type { Metadata } from "next";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { MarketExplorer } from "@/components/market-explorer";

export const metadata: Metadata = { title: "Markets" };

export default function MarketsPage() {
  return (
    <div className="page markets-page">
      <PageHeader
        eyebrow="Market graph · 44,790 companies"
        title="Find a market worth learning from."
        description="Segments are scored against the approved offer, customer proof, exclusions, and real outcomes. Select a node to see why it fits."
        actions={<><button className="button"><Icon name="search" size={15} />Search companies</button><button className="button button-primary"><Icon name="plus" size={15} />New segment</button></>}
      />
      <MarketExplorer />
    </div>
  );
}
