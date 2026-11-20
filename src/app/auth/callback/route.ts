import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { requestOrigin } from "@/lib/connect/oauth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Where the confirmation email's link lands. Handles both link styles
 * Supabase can send: a PKCE `code`, or a `token_hash` + `type`.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  // The address the browser used (another computer on the network, say), not
  // the dev server's own idea of it, which is always localhost.
  const origin = requestOrigin(request);
  const rawNext = searchParams.get("next") ?? "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.redirect(`${origin}/`);

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
      : { error: new Error("Missing confirmation code") };

  if (error) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent("That link has expired or was already used. Sign in or request a new one.")}`);
  }
  return NextResponse.redirect(`${origin}${next}`);
}
