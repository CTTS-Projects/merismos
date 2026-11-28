import { z } from "zod";
import { integrationStatus } from "@/lib/env";
import { ResearchError } from "@/lib/research/common";
import { suggestCompetitors } from "@/lib/research/competitors";
import { routeContext, twinContext } from "@/lib/research/route-context";

export const maxDuration = 120;

const requestSchema = z.object({
  company: z.string().max(200).optional(),
  domain: z.string().max(253).optional(),
  where: z.string().max(80).optional(),
  size: z.enum(["any", "similar", "leaders"]).optional(),
  kind: z.enum(["both", "direct", "indirect"]).optional(),
});

/** POST /api/research/competitors/suggest → { suggestions, domains }: a filtered web-search shortlist for the person to pick from. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!integrationStatus().ai) {
    const suggestions = [
      { domain: "rival-one.example", name: "Rival One", kind: "direct", why: "Invoicing software sold to the same small agencies." },
      { domain: "rival-two.example", name: "Rival Two", kind: "direct", why: "Payment reminders for freelancers and studios." },
      { domain: "rival-three.example", name: "Rival Three", kind: "indirect", why: "Accounting tool whose reminders do part of the job." },
    ];
    return Response.json({ suggestions, domains: suggestions.map((item) => item.domain), sample: true });
  }
  const context = await routeContext();
  if (context instanceof Response) return context;
  const twin = context.saved ? await twinContext(context.workspace) : null;
  const company = twin?.company || parsed.data?.company || "";
  const domain = twin?.domain || parsed.data?.domain || "";
  if (!company && !domain) return Response.json({ error: "Finish Your business first, or enter your company name." }, { status: 400 });
  try {
    const filters = { where: parsed.data?.where, size: parsed.data?.size, kind: parsed.data?.kind };
    const { suggestions, domains, usage } = await suggestCompetitors(company || domain, domain, twin?.summary ?? "", filters);
    return Response.json({ suggestions, domains, usage });
  } catch (error) {
    return Response.json({ error: error instanceof ResearchError ? error.message : "Couldn't suggest competitors." }, { status: 502 });
  }
}
