import { normalizeWebsiteUrl } from "@/lib/analysis/url-safety";
import { BrandReadError, readBrandFromWebsite } from "@/lib/brand/read";
import { belongsToBrand, brandUrl } from "@/lib/brand/sources";
import { routeContext } from "@/lib/research/route-context";

export const maxDuration = 60;

/** POST /api/brand/read → the colours, fonts and logo on the business's own website. Nothing is saved until the owner presses Save. */
export async function POST(request: Request) {
  const input = request.body ? await request.json().catch(() => null) : {};
  if (!input || typeof input !== "object" || Array.isArray(input) || (input.brandPage !== undefined && typeof input.brandPage !== "string") ||
    (input.workspaceId !== undefined && (typeof input.workspaceId !== "string" || input.workspaceId.length > 64))) {
    return Response.json({ error: "Enter a valid brand page URL." }, { status: 400 });
  }
  const context = await routeContext(input.workspaceId);
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: "Sign in first." }, { status: 401 });
  const domain = context.workspace.domain;
  if (!domain) return Response.json({ error: "Add your website on step 1 first, or set your brand up by hand below." }, { status: 400 });
  const home = normalizeWebsiteUrl(domain);
  if (!home) return Response.json({ error: "Check your website address in Business profile." }, { status: 400 });
  const address = (input.brandPage ?? "").trim();
  const guide = address && address.length <= 2048 && (/^https?:\/\//i.test(address) || address.startsWith("/")) ? brandUrl(address, home) : null;
  if (address && (!guide || !belongsToBrand(guide, home))) {
    return Response.json({ error: "Enter a public brand page URL on this project’s website or a subdomain." }, { status: 400 });
  }
  try {
    const { text: _text, ...found } = await readBrandFromWebsite(home, guide ?? undefined);
    return Response.json(found);
  } catch (error) {
    if (!(error instanceof BrandReadError)) console.error("[brand/read]", error);
    return Response.json({ error: error instanceof BrandReadError ? error.message : `Couldn't read ${home.hostname}. Try again, or set your brand up by hand below.` }, { status: 502 });
  }
}
