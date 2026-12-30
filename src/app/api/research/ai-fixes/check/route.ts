import { z } from "zod";
import { safeFetch } from "@/lib/analysis/reader";
import { normalizeWebsiteUrl, sameSite } from "@/lib/analysis/url-safety";
import { latestRun } from "@/lib/data/research-store";
import { fixExtras, verifyPageFix } from "@/lib/research/ai-fix-publishing";
import type { AiFixesResult } from "@/lib/research/ai-fixes-rules";
import { routeContext } from "@/lib/research/route-context";
import { sampleAiFixes } from "@/lib/research/samples";

export const maxDuration = 20;

const CheckRequest = z.object({ page: z.string().max(2048), runId: z.string().uuid().optional() });

export async function POST(request: Request) {
  const input = CheckRequest.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "Choose a page from your saved fixes." }, { status: 400 });
  const { page: pageUrl, runId } = input.data;

  let result: AiFixesResult;
  if (runId) {
    const context = await routeContext();
    if (context instanceof Response) return context;
    if (!context.saved) return Response.json({ error: "Sign in to check your published page." }, { status: 401 });
    const saved = await latestRun<AiFixesResult>(context.workspace.id, "ai_fixes", context.supabase);
    if (saved?.id !== runId) return Response.json({ error: "Open your latest page fixes and try again." }, { status: 409 });
    result = saved.result;
  } else {
    result = sampleAiFixes();
  }

  const page = result.pages.find((entry) => entry.url === pageUrl);
  if (!page) return Response.json({ error: "Choose a page from your saved fixes." }, { status: 404 });
  const checkedAt = new Date().toISOString();
  if (!runId) {
    const { schema } = fixExtras(result, page);
    const exampleHtml = "<head>" + schema + "</head><main><p>" + page.opening + "</p></main>";
    return Response.json({ checks: verifyPageFix(result, page, exampleHtml), checkedAt, example: true });
  }

  const url = normalizeWebsiteUrl(page.url);
  const brandUrl = normalizeWebsiteUrl(result.domain) ?? normalizeWebsiteUrl(result.pages[0]?.url ?? "");
  if (!url || !brandUrl || !sameSite(url.hostname, brandUrl.hostname)) {
    return Response.json({ error: "This check can only open saved pages on your business website." }, { status: 422 });
  }

  try {
    const response = await safeFetch(url, "text/html,application/xhtml+xml", {
      signal: AbortSignal.timeout(10_000),
      allowUrl: (target) => Boolean(normalizeWebsiteUrl(target.href) && sameSite(target.hostname, brandUrl.hostname)),
    });
    const html = response && await readPublishedHtml(response);
    if (html) return Response.json({ checks: verifyPageFix(result, page, html), checkedAt, example: false });
  } catch {
    // Blocked requests and unreadable pages are distinct from missing copy.
  }
  return Response.json({ error: "We couldn’t read the published page. Check that it opens publicly and try again." }, { status: 502 });
}

async function readPublishedHtml(response: Response): Promise<string | null> {
  if (!response.ok || !response.headers.get("content-type")?.includes("html") || !response.body) {
    await response.body?.cancel();
    return null;
  }
  const limit = 3_000_000;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return html + decoder.decode();
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        return null;
      }
      html += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}
