"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "@/app/actions/auth";
import { Icon } from "@/components/icon";

/** `invite` comes from an invite link: it lets that email create an account even when sign-ups are limited. */
export function LoginForm({ next, initialError, invite, defaultEmail, startMode = "signin" }: { next: string; initialError?: string; invite?: string; defaultEmail?: string; startMode?: "signin" | "signup" }) {
  const [mode, setMode] = useState<"signin" | "signup">(startMode);
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [signInState, signInAction, signingIn] = useActionState<AuthState, FormData>(signIn, { error: initialError });
  const [signUpState, signUpAction, signingUp] = useActionState<AuthState, FormData>(signUp, {});
  const state = mode === "signin" ? signInState : signUpState;
  const pending = signingIn || signingUp;

  return (
    <form className="auth-form" action={mode === "signin" ? signInAction : signUpAction}>
      <input type="hidden" name="next" value={next} />
      {invite ? <input type="hidden" name="invite" value={invite} /> : null}
      <div className="auth-tabs" role="tablist" aria-label="Account">
        <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "active" : ""} onClick={() => setMode("signin")}>
          Sign in
        </button>
        <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>
          Create account
        </button>
      </div>

      <label className="field">
        <span>Work email</span>
        <input name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          name="password"
          type="password"
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          required
          minLength={8}
          placeholder={mode === "signin" ? "Your password" : "At least 8 characters"}
        />
      </label>

      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
      {state.message ? <p className="auth-message" role="status"><Icon name="mail" size={15} />{state.message}</p> : null}

      <button className="button button-primary auth-submit" type="submit" disabled={pending}>
        {pending ? "Working…" : mode === "signin" ? "Sign in" : "Create account"}
        {pending ? null : <Icon name="arrowRight" size={16} />}
      </button>
    </form>
  );
}
