import Link from "next/link";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";

/** A tool opened before the business exists, with examples turned off (SHOW_EXAMPLES). */
export function NeedsBusiness({ title, description }: { title: string; description: string }) {
  return (
    <div className="page research-page">
      <PageHeader title={title} description={description} />
      <section className="card connect-card brand-banner">
        <div>
          <h2>Set up your business first</h2>
          <p>Merismos reads your website, or a few answers from you, and builds everything here from that. It takes about a minute.</p>
        </div>
        <Link className="button button-inverse button-large" href="/onboarding">Start<Icon name="arrowRight" size={16} /></Link>
      </section>
    </div>
  );
}
