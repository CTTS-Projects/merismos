"use client";

import { useActionState, useEffect, useState } from "react";
import { countView, submitLead, type LeadState } from "@/app/actions/landing";

/** Remembers the version this visitor saw, and counts them once per page. */
export function LandingVisit({ slug, version }: { slug: string; version: string }) {
  useEffect(() => {
    document.cookie = `mlp_${slug}=${version}; path=/p/${slug}; max-age=${60 * 60 * 24 * 90}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    const seen = `mlp_seen_${slug}`;
    try {
      if (localStorage.getItem(seen)) return;
      localStorage.setItem(seen, "1");
    } catch {
      // Storage blocked: count anyway.
    }
    void countView(slug, version);
  }, [slug, version]);
  return null;
}

export function LeadForm({
  slug,
  version,
  business,
  cta,
  askCompany,
  askMessage,
  source,
  preview,
  followUps,
}: {
  slug: string;
  version: string;
  business: string;
  cta: string;
  askCompany: boolean;
  askMessage: boolean;
  source: string;
  preview: boolean;
  followUps: boolean;
}) {
  const [state, action, pending] = useActionState<LeadState, FormData>(submitLead, {});
  const [started, setStarted] = useState("");
  useEffect(() => setStarted(String(Date.now())), []);

  if (state.done) {
    return (
      <div className="lp-thanks" role="status">
        <h2>Thank you</h2>
        <p>{business} has your details and will be in touch.</p>
      </div>
    );
  }
  return (
    <form action={action} className="lp-form">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="started" value={started} />
      <label className="lp-trap" aria-hidden="true">
        Leave this empty
        <input name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
      <label className="lp-field">
        <span>Your name</span>
        <input name="name" autoComplete="name" maxLength={120} defaultValue={state.fields?.name} />
      </label>
      <label className="lp-field">
        <span>Email</span>
        <input name="email" type="email" required autoComplete="email" maxLength={254} defaultValue={state.fields?.email} />
      </label>
      {askCompany ? (
        <label className="lp-field">
          <span>Company</span>
          <input name="company" autoComplete="organization" maxLength={160} defaultValue={state.fields?.company} />
        </label>
      ) : null}
      {askMessage ? (
        <label className="lp-field">
          <span>Anything we should know? (optional)</span>
          <textarea name="message" rows={3} maxLength={2000} defaultValue={state.fields?.message} />
        </label>
      ) : null}
      {followUps ? (
        <label className="lp-follow-up-consent">
          <input type="checkbox" name="followUpConsent" value="yes" />
          <span>I’d like to receive follow-up emails from {business}. I can unsubscribe at any time.</span>
        </label>
      ) : null}
      {state.error ? <p className="lp-error" role="alert">{state.error}</p> : null}
      <button type="submit" className="lp-button" disabled={pending || preview}>
        {pending ? "Sending…" : cta}
      </button>
      {preview ? <p className="lp-note">Preview: the form works once the page is live.</p> : null}
    </form>
  );
}
