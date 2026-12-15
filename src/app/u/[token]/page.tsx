import type { Metadata } from "next";
import { UnsubscribeButton } from "@/components/unsubscribe-button";

export const metadata: Metadata = { title: { absolute: "Unsubscribe" }, robots: { index: false, follow: false } };

export default async function UnsubscribePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main className="lp lp-unsubscribe">
      <section className="lp-unsubscribe-box">
        <h1>Stop these emails?</h1>
        <p>You&rsquo;ll stop getting follow-up emails from this business. It takes effect straight away.</p>
        <UnsubscribeButton token={token} />
      </section>
      <footer className="lp-foot"><span>Sent with Merismos on behalf of the business you contacted.</span></footer>
    </main>
  );
}
