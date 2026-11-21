"use client";

import { useActionState } from "react";
import { Check } from "lucide-react";
import { requestAccess, type AccessState } from "@/app/actions/access";

export function AccessForm({ contactEmail }: { contactEmail: string | null }) {
  const [state, action, pending] = useActionState<AccessState, FormData>(requestAccess, {});

  if (state.done) {
    return (
      <div className="lp-form-done" role="status">
        <span className="lp-tile"><Check size={22} strokeWidth={2.4} /></span>
        <h3>You&rsquo;re on the list.</h3>
        <p>We&rsquo;ll email <strong>{state.email}</strong> as soon as your spot is ready.</p>
      </div>
    );
  }

  return (
    <form action={action} className="lp-form" noValidate>
      <h3>Request early access</h3>
      <label>
        <span>Work email</span>
        <input name="email" type="email" required autoComplete="email" placeholder="you@company.com" defaultValue={state.email} />
      </label>
      <label>
        <span>Website <em>(optional)</em></span>
        <input name="website" type="text" inputMode="url" autoComplete="url" placeholder="yourcompany.com" defaultValue={state.website} />
      </label>
      {/* Left empty by people; bots fill it in. */}
      <input name="company_site" type="text" tabIndex={-1} autoComplete="off" className="lp-hp" aria-hidden="true" />
      {state.error ? <p className="lp-form-error" role="alert">{state.error}</p> : null}
      <button className="lp-button lp-button-primary" type="submit" disabled={pending}>{pending ? "Sending…" : "Request access"}</button>
      <p className="lp-form-note">
        We only use your email to reply.{contactEmail ? <> Questions: <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.</> : null} <a href="/privacy">Privacy</a>
      </p>
    </form>
  );
}
