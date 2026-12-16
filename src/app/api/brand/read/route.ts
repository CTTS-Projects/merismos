import { BrandReadError, readBrandFromWebsite } from "@/lib/brand/read";
import { routeContext } from "@/lib/research/route-context";

export const maxDuration = 60;

/** POST /api/brand/read → the colours, fonts and logo on the business's own website. Nothing is saved until the owner presses Save. */
export async function POST() {
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: "Sign in first." }, { status: 401 });
  const domain = context.workspace.domain;
  if (!domain) return Response.json({ error: "Add your website on step 1 first, or set your brand up by hand below." }, { status: 400 });
  let home: URL;
  try {
    home = new URL(/^https?:\/\//.test(domain) ? domain : `https://${domain}`);
  } catch {
    return Response.json({ error: "Your website address looks wrong. Check it on step 1." }, { status: 400 });
  }
  try {
    const { text: _text, ...found } = await readBrandFromWebsite(home);
    return Response.json(found);
  } catch (error) {
    if (!(error instanceof BrandReadError)) console.error("[brand/read]", error);
    return Response.json({ error: error instanceof BrandReadError ? error.message : `Couldn't read ${home.hostname}. Try again, or set your brand up by hand below.` }, { status: 502 });
  }
}
