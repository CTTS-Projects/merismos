import { authEmails, hookPayload } from "@/lib/auth-email/content";
import { verifyWebhook } from "@/lib/auth-email/webhook";
import { sendEmail } from "@/lib/delivery/email";

/**
 * POST /api/auth/email-hook → Supabase Auth's "Send Email" hook. Supabase
 * calls this instead of sending its own emails, and we send Merismos-branded
 * ones through Resend. Set it up in Supabase → Authentication → Hooks with
 * this address, and put the secret it shows in SEND_EMAIL_HOOK_SECRET.
 * Supabase waits at most 5 seconds and expects JSON back.
 */
export async function POST(request: Request) {
  const secret = process.env.SEND_EMAIL_HOOK_SECRET?.trim();
  if (!secret) return hookError(500, "SEND_EMAIL_HOOK_SECRET isn't set, so Merismos can't send sign-in emails.");

  const body = await request.text();
  const id = request.headers.get("webhook-id");
  const check = verifyWebhook(secret, { id, timestamp: request.headers.get("webhook-timestamp"), signature: request.headers.get("webhook-signature") }, body);
  if (!check.ok) return hookError(401, check.reason);

  let payload;
  try {
    payload = hookPayload.parse(JSON.parse(body));
  } catch {
    return hookError(400, "The hook payload couldn't be read.");
  }

  const contactEmail = process.env.CONTACT_EMAIL?.trim();
  const emails = authEmails(payload, { appUrl: process.env.APP_URL, contactEmail });
  if (emails.length === 0) {
    console.warn("[email-hook] nothing to send for", payload.email_data.email_action_type);
    return Response.json({});
  }

  const results = await Promise.all(
    emails.map((email, index) =>
      sendEmail({
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
        fromName: "Merismos",
        ...(contactEmail ? { replyTo: contactEmail } : {}),
        idempotencyKey: id ? `auth-${id}-${index}` : undefined,
        timeoutMs: 4_000,
      }),
    ),
  );
  const failed = results.find((result) => !result.sent);
  if (failed) {
    console.error("[email-hook] send failed:", failed.error);
    return hookError(500, failed.error ?? "Couldn't send the email.");
  }
  return Response.json({});
}

/** Supabase's error shape; it shows the message in its Auth logs. */
function hookError(status: number, message: string) {
  return Response.json({ error: { http_code: status, message } }, { status });
}
