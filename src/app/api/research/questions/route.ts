import { z } from "zod";
import { getInputs } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { ResearchError } from "@/lib/research/claude";
import { routeContext, twinContext } from "@/lib/research/route-context";
import { SAMPLE_QUESTIONS } from "@/lib/research/samples";
import { draftQuestions } from "@/lib/research/visibility";

export const maxDuration = 120;

const requestSchema = z.object({ company: z.string().max(200).optional(), about: z.string().max(1000).optional() });

/** POST /api/research/questions → { questions }: buyer questions drafted from the Business Twin. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!integrationStatus().anthropic) return Response.json({ questions: SAMPLE_QUESTIONS, sample: true });
  const context = await routeContext();
  if (context instanceof Response) return context;
  const twin = context.saved ? await twinContext(context.workspace) : null;
  const competitors = context.saved ? await getInputs(context.workspace.id, "competitors") : [];
  const company = twin?.company || parsed.data?.company || "";
  if (!company) return Response.json({ error: "Analyse your website first, or enter your brand name." }, { status: 400 });
  try {
    const { questions } = await draftQuestions({
      company,
      summary: twin?.summary || parsed.data?.about || "",
      buyer: twin?.buyer ?? "",
      segments: twin?.segments ?? [],
      competitors,
    });
    return Response.json({ questions });
  } catch (error) {
    return Response.json({ error: error instanceof ResearchError ? error.message : "Couldn't draft questions." }, { status: 502 });
  }
}
