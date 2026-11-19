import { NextResponse } from "next/server";
import { z } from "zod";

const requestSchema = z.object({
  url: z.string().trim().min(3).transform((value) => {
    if (/^https?:\/\//i.test(value)) return value;
    return `https://${value}`;
  }).pipe(z.url()),
});

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid company website, such as acme.com." }, { status: 400 });
  }

  const domain = new URL(parsed.data.url).hostname.replace(/^www\./, "");
  const companyName = domain.split(".")[0]
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  // Development adapter: preserves the production API contract while the live
  // crawler, evidence extractor, and data-provider connectors are integrated.
  return NextResponse.json({
    domain,
    companyName,
    summary: `${companyName} appears to sell a specialized business solution. Merismos found a founder-led sales motion, a proof-rich website, and an opportunity to make customer acquisition more repeatable.`,
    facts: [
      { label: "Offer", value: "B2B software or professional service", confidence: 88 },
      { label: "Sales motion", value: "Founder-led, demo or consultation", confidence: 82 },
      { label: "Best proof", value: "Visible customer outcomes and case material", confidence: 76 },
    ],
    segments: [
      { name: "Founder-led B2B SaaS", fit: 92, companies: "18.4k", reason: "High pain, short authority chain" },
      { name: "Digital product studios", fit: 86, companies: "12.6k", reason: "Strong proof, uneven project pipeline" },
      { name: "RevOps consultancies", fit: 81, companies: "4.3k", reason: "High readiness, agency expansion path" },
    ],
    message: {
      subject: `${companyName}'s next growth experiment`,
      body: `Hi Maya,\n\nNoticed ${companyName} has strong proof on the site, but the path from that proof to a repeatable pipeline still looks founder-led.\n\nMerismos turns those customer results into a governed outbound experiment, then shows which activity creates qualified pipeline—not just replies.\n\nWorth mapping one segment together?`,
    },
    adapter: "development",
  });
}
