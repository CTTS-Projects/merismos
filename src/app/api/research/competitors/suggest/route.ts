import { z } from "zod";
import { integrationStatus } from "@/lib/env";
import { ResearchError } from "@/lib/research/claude";
import { suggestCompetitors } from "@/lib/research/competitors";
import { routeContext, twinContext } from "@/lib/research/route-context";

export const maxDuration = 120;

const requestSchema = z.object({ company: z.string().max(200).optional(), domain: z.string().max(253).optional() });

/** POST /api/research/competitors/suggest → { domains }: a web-search shortlist for the person to confirm. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!integrationStatus().anthropic) return Response.json({ domains: ["rival-one.example", "rival-two.example"], sample: true });
  const context = await routeContext();
  if (context instanceof Response) return context;
  const twin = context.saved ? await twinContext(context.workspace) : null;
  const company = twin?.company || parsed.data?.company || "";
  const domain = twin?.domain || parsed.data?.domain || "";
  if (!company && !domain) return Response.json({ error: "Analyse your website first, or enter your company name." }, { status: 400 });
  try {
    const { domains, usage } = await suggestCompetitors(company || domain, domain, twin?.summary ?? "");
    return Response.json({ domains, usage });
  } catch (error) {
    return Response.json({ error: error instanceof ResearchError ? error.message : "Couldn't suggest competitors." }, { status: 502 });
  }
}
