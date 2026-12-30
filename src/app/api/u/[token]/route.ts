import { unsubscribe } from "@/app/actions/unsubscribe";

/** POST /api/u/:token → one-click unsubscribe from a mail app (RFC 8058, List-Unsubscribe-Post). */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const form = await request.formData().catch(() => null);
  if (form?.get("List-Unsubscribe") !== "One-Click") return new Response(null, { status: 400 });
  const { token } = await params;
  const business = await unsubscribe(token);
  return business ? new Response(null, { status: 204 }) : Response.json({ error: "That link doesn't work." }, { status: 404 });
}
