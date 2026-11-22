"use client";

import { useActionState } from "react";
import { requestAccess, type AccessState } from "@/app/actions/access";

/** One field: an email address for early access. */
export function AccessForm() {
  const [state, action, pending] = useActionState<AccessState, FormData>(requestAccess, {});

  if (state.done) {
    return (
      <p className="lp-done" role="status">
        <strong>You&rsquo;re on the list.</strong> We&rsquo;ll email {state.email} when your spot is ready.
      </p>
    );
  }

  return (
    <form action={action} className="lp-form" noValidate>
      <div className="lp-form-row">
        <label className="sr-only" htmlFor="lp-email">Work email</label>
        <input id="lp-email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" defaultValue={state.email} />
        <button className="lp-button lp-button-primary" type="submit" disabled={pending}>{pending ? "Sending…" : "Get early access"}</button>
      </div>
      {/* Left empty by people; bots fill it in. */}
      <input name="company_site" type="text" tabIndex={-1} autoComplete="off" className="lp-hp" aria-hidden="true" />
      {state.error ? (
        <p className="lp-form-error" role="alert">{state.error}</p>
      ) : (
        <p className="lp-form-note">We&rsquo;re letting in a few businesses at a time.</p>
      )}
    </form>
  );
}
