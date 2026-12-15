import { z } from "zod";
import { developmentAnalysis } from "@/lib/analysis/development";
import { AiError } from "@/lib/ai";
import { extractBusinessTwin, finalizeDraft } from "@/lib/analysis/extract";
import { ANSWER_QUESTIONS, ANSWERS_SOURCE, answersToText, MAX_ANSWER_CHARS, type BusinessAnswers } from "@/lib/analysis/answers";
import { readWebsite, ReaderError, type ReadPage, type ReadResult } from "@/lib/analysis/reader";
import type { AnalysisResult, AnalyzeEvent } from "@/lib/analysis/types";
import { normalizeWebsiteUrl } from "@/lib/analysis/url-safety";
import { completeAnalysis, ensureWorkspace, failAnalysis, startAnalysis, StoreError } from "@/lib/data/analysis-store";
import { loadBusinesses, pickedBusiness } from "@/lib/data/viewer";
import { integrationStatus, isEmailAllowed } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Reading a site and drafting the twin usually takes 30–90 seconds.
export const maxDuration = 300;

const answerText = z.string().trim().max(MAX_ANSWER_CHARS).default("");
const answersSchema = z.object(Object.fromEntries(ANSWER_QUESTIONS.map((question) => [question.key, answerText]))) as unknown as z.ZodType<BusinessAnswers>;
const requestSchema = z.union([z.object({ url: z.string().max(2048) }), z.object({ answers: answersSchema })]);

/**
 * POST /api/analyze → streams newline-delimited JSON events:
 * progress events while it reads, analyses, checks and saves, then a result
 * (or an error). Without an AI key it returns the development sample.
 *
 * Send { url } to read a website, or { answers } when the business has no
 * website: the answers then stand in for the site's pages.
 */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);

  let input: { source: "website"; home: URL; domain: string } | { source: "answers"; answers: BusinessAnswers; domain: "" };
  if (parsed.success && "answers" in parsed.data) {
    const answers = parsed.data.answers;
    const missing = ANSWER_QUESTIONS.find((question) => question.required && !answers[question.key]);
    if (missing) return Response.json({ error: `Answer “${missing.label}” first.` }, { status: 400 });
    input = { source: "answers", answers, domain: "" };
  } else {
    const home = parsed.success && "url" in parsed.data ? normalizeWebsiteUrl(parsed.data.url) : null;
    if (!home) return Response.json({ error: "Enter a valid company website, such as acme.com." }, { status: 400 });
    input = { source: "website", home, domain: home.hostname.replace(/^www\./, "") };
  }
  const domain = input.domain;

  const integrations = integrationStatus();
  if (!integrations.ai) {
    if (input.source === "answers") {
      const name = input.answers.name;
      const sample = { ...developmentAnalysis(name), domain: "", companyName: name, source: "answers" as const, answers: input.answers };
      return stream(async (send) => send({ type: "result", analysis: sample }));
    }
    return stream(async (send) => send({ type: "result", analysis: developmentAnalysis(domain) }));
  }

  // Live analysis spends API credit, so it requires a signed-in, allowed user.
  const supabase = await createSupabaseServerClient();
  let user: { id: string; email: string } | null = null;
  if (supabase) {
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims?.sub) return Response.json({ error: "Sign in to run a live analysis." }, { status: 401 });
    user = { id: data.claims.sub, email: typeof data.claims.email === "string" ? data.claims.email : "" };
    // ALLOWED_EMAILS decides who may start a business; anyone invited into one may work in it.
    if (!isEmailAllowed(user.email) && (await loadBusinesses(supabase, user.id)).businesses.length === 0) {
      return Response.json({ error: "This account isn't allowed to run analyses." }, { status: 403 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Live analysis needs sign-in. Add your Supabase keys first." }, { status: 503 });
  }

  // Read before streaming: the business the person is working in.
  const picked = supabase ? await pickedBusiness() : undefined;

  return stream(async (send) => {
    let workspaceId: string | null = null;
    let analysisId: string | null = null;
    let saveNote: string | undefined;

    if (supabase && user) {
      try {
        workspaceId = await ensureWorkspace(supabase, user.id, input.source === "answers" ? { name: input.answers.name, domain: null } : { name: domain, domain }, picked);
        analysisId = await startAnalysis(supabase, workspaceId, input.source === "answers" ? ANSWERS_SOURCE : input.home.toString());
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
      let read: ReadResult | { reader?: undefined; note?: undefined; pages: ReadPage[] };
      if (input.source === "answers") {
        send({ type: "progress", stage: "reading", message: "Reading your answers" });
        read = { pages: [{ url: ANSWERS_SOURCE, title: "Your answers", text: answersToText(input.answers) }] };
      } else {
        send({ type: "progress", stage: "reading", message: "Reading your website" });
        read = await readWebsite(input.home, (message) => send({ type: "progress", stage: "reading", message }));
        if (read.pages.length === 0) throw new ReaderError("No readable pages were found on that website.");
      }

      send({
        type: "progress",
        stage: "analysing",
        message: input.source === "answers" ? "Drafting the Business Twin" : `Read ${read.pages.length} page${read.pages.length === 1 ? "" : "s"}. Drafting the Business Twin`,
      });
      const { draft, usage } = await extractBusinessTwin(domain, read.pages, input.source);

      send({ type: "progress", stage: "checking", message: "Checking every claim against its source" });
      const finished = finalizeDraft(domain, draft, read.pages);
      const result: Omit<AnalysisResult, "saved"> = {
        mode: "live",
        source: input.source,
        ...finished,
        // The owner typed their name; keep it exactly.
        ...(input.source === "answers" ? { companyName: input.answers.name, answers: input.answers } : {}),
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
        error instanceof ReaderError || error instanceof AiError || error instanceof StoreError
          ? error.message
          : "The analysis failed unexpectedly. Try again.";
      if (!(error instanceof ReaderError || error instanceof AiError || error instanceof StoreError)) {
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
