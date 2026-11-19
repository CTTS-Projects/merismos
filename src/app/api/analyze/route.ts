import { z } from "zod";
import { developmentAnalysis } from "@/lib/analysis/development";
import { extractBusinessTwin, ExtractionError, finalizeDraft } from "@/lib/analysis/extract";
import { readWebsite, ReaderError } from "@/lib/analysis/reader";
import type { AnalysisResult, AnalyzeEvent } from "@/lib/analysis/types";
import { normalizeWebsiteUrl } from "@/lib/analysis/url-safety";
import { completeAnalysis, ensureWorkspace, failAnalysis, startAnalysis, StoreError } from "@/lib/data/analysis-store";
import { integrationStatus, isEmailAllowed } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Reading a site and drafting the twin usually takes 30–90 seconds.
export const maxDuration = 300;

const requestSchema = z.object({ url: z.string().max(2048) });

/**
 * POST /api/analyze → streams newline-delimited JSON events:
 * progress events while it reads, analyses, checks and saves, then a result
 * (or an error). Without a Claude key it returns the development sample.
 */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  const home = parsed.success ? normalizeWebsiteUrl(parsed.data.url) : null;
  if (!home) return Response.json({ error: "Enter a valid company website, such as acme.com." }, { status: 400 });
  const domain = home.hostname.replace(/^www\./, "");

  const integrations = integrationStatus();
  if (!integrations.anthropic) {
    return stream(async (send) => send({ type: "result", analysis: developmentAnalysis(domain) }));
  }

  // Live analysis spends API credit, so it requires a signed-in, allowed user.
  const supabase = await createSupabaseServerClient();
  let user: { id: string; email: string } | null = null;
  if (supabase) {
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims?.sub) return Response.json({ error: "Sign in to run a live analysis." }, { status: 401 });
    user = { id: data.claims.sub, email: typeof data.claims.email === "string" ? data.claims.email : "" };
    if (!isEmailAllowed(user.email)) return Response.json({ error: "This account isn't allowed to run analyses." }, { status: 403 });
  } else if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Live analysis needs sign-in. Add your Supabase keys first." }, { status: 503 });
  }

  return stream(async (send) => {
    let workspaceId: string | null = null;
    let analysisId: string | null = null;
    let saveNote: string | undefined;

    if (supabase && user) {
      try {
        workspaceId = await ensureWorkspace(supabase, user.id, domain);
        analysisId = await startAnalysis(supabase, workspaceId, home.toString());
      } catch (error) {
        if (error instanceof StoreError && /reached \d+ analyses/.test(error.message)) throw error;
        saveNote = error instanceof Error ? error.message : "Couldn't save to the database.";
        workspaceId = null;
        analysisId = null;
      }
    } else {
      saveNote = "Not saved: add your Supabase keys to keep analyses.";
    }

    try {
      send({ type: "progress", stage: "reading", message: "Reading your website" });
      const read = await readWebsite(home, (message) => send({ type: "progress", stage: "reading", message }));
      if (read.pages.length === 0) throw new ReaderError("No readable pages were found on that website.");

      send({
        type: "progress",
        stage: "analysing",
        message: `Read ${read.pages.length} page${read.pages.length === 1 ? "" : "s"}. Drafting the Business Twin`,
      });
      const { draft, usage } = await extractBusinessTwin(domain, read.pages);

      send({ type: "progress", stage: "checking", message: "Checking every claim against its source" });
      const result: Omit<AnalysisResult, "saved"> = {
        mode: "live",
        ...finalizeDraft(domain, draft, read.pages),
        pages: read.pages.map((page) => ({ url: page.url, title: page.title })),
        reader: read.reader,
        readerNote: read.note,
        usage,
        saveNote,
      };

      let saved: AnalysisResult["saved"] = null;
      if (supabase && workspaceId && analysisId) {
        send({ type: "progress", stage: "saving", message: "Saving the draft" });
        try {
          const twinId = await completeAnalysis(supabase, workspaceId, analysisId, read.pages, result);
          saved = { workspaceId, analysisId, twinId };
        } catch (error) {
          result.saveNote = error instanceof Error ? error.message : "Couldn't save the draft.";
        }
      }

      send({ type: "result", analysis: { ...result, saved } });
    } catch (error) {
      const message =
        error instanceof ReaderError || error instanceof ExtractionError || error instanceof StoreError
          ? error.message
          : "The analysis failed unexpectedly. Try again.";
      if (!(error instanceof ReaderError || error instanceof ExtractionError || error instanceof StoreError)) {
        console.error("[analyze]", error);
      }
      if (supabase && workspaceId && analysisId) await failAnalysis(supabase, workspaceId, analysisId, message).catch(() => {});
      throw new StoreError(message);
    }
  });
}

function stream(work: (send: (event: AnalyzeEvent) => void) => Promise<void>): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AnalyzeEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // The browser went away; keep working so the result is still saved.
        }
      };
      try {
        await work(send);
      } catch (error) {
        send({ type: "error", message: error instanceof Error ? error.message : "The analysis failed." });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
