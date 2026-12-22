import type { Metadata } from "next";
import Link from "next/link";
import { Meter } from "@/components/charts/meter";
import { BestSellerTool } from "@/components/growth/best-seller-tool";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus, showExamples } from "@/lib/env";
import { readiness } from "@/lib/growth/readiness";
import { gatherGrowth, type GrowthData } from "@/lib/growth/gather";
import { sampleGrowth } from "@/lib/growth/sample-growth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NeedsBusiness } from "@/components/needs-business";

export const metadata: Metadata = { title: "Best-seller plan" };

export default async function BestSellerPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" && !viewer.setupNeeded ? viewer.workspace : null;
  if (viewer.mode === "live" && !viewer.setupNeeded && !workspace && !showExamples(true)) return <NeedsBusiness title="Best-seller plan" description="How to make yours the product buyers pick, from everything Merismos knows." />;
  const supabase = workspace ? await createSupabaseServerClient() : null;
  const data: GrowthData = workspace && supabase ? await gatherGrowth(workspace, supabase) : sampleGrowth();
  const ready = readiness(data);
  const done = ready.filter((item) => item.done).length;

  return (
    <div className="page research-page">
      <PageHeader title="Best-seller plan" description="How to make yours the product buyers pick, from everything Merismos knows." />
      {!workspace ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>This is an example.</strong> Sign in to get a plan for your own business.</span></div>
      ) : null}

      <section className="card chart-card">
        <header><h2>Readiness</h2><p>{done} of {ready.length} in place. The more that&rsquo;s in place, the sharper the plan.</p></header>
        <Meter value={done} max={ready.length} label="Best-seller readiness" />
        <ul className="readiness-grid">
          {ready.map((item) => (
            <li key={item.key} className={item.done ? "done" : ""}>
              <span className="readiness-mark" aria-hidden="true">{item.done ? <Icon name="check" size={13} strokeWidth={2.6} /> : null}</span>
              <div>
                {item.done ? <strong>{item.label}</strong> : <Link href={item.href}>{item.label}</Link>}
                <small>{item.detail}</small>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <BestSellerTool initial={data.plan} live={Boolean(workspace) && integrationStatus().ai} />
    </div>
  );
}
