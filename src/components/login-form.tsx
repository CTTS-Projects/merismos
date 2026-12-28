"use client";

import { ActionButton } from "@/components/action-button";
import { useActionState, useState } from "react";
import { requestPasswordReset, resendConfirmation, signIn, signUp, type AuthState } from "@/app/actions/auth";
import { Icon } from "@/components/icon";
import { PasswordField } from "@/components/password-field";

type Mode = "signin" | "signup" | "reset";

/** `invite` comes from an invite link: it lets that email create an account even when sign-ups are limited. */
export function LoginForm({ next, initialError, invite, defaultEmail, startMode = "signin" }: { next: string; initialError?: string; invite?: string; defaultEmail?: string; startMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(startMode);
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [signInState, signInAction, signingIn] = useActionState<AuthState, FormData>(signIn, { error: initialError });
  const [signUpState, signUpAction, signingUp] = useActionState<AuthState, FormData>(signUp, {});
  const [resetState, resetAction, resetting] = useActionState<AuthState, FormData>(requestPasswordReset, {});
  const [resendState, resendAction, resending] = useActionState<AuthState, FormData>(resendConfirmation, {});
  const state = mode === "signin" ? signInState : mode === "signup" ? signUpState : resetState;
  const pending = signingIn || signingUp || resetting || resending;
  const sameEmail = (other?: string) => (other ?? "").trim().toLowerCase() === email.trim().toLowerCase();
  // The account was made and the link sent to the address still in the box.
  const sentTo = mode === "signup" && Boolean(signUpState.message) && sameEmail(signUpState.email);
  // After sign-up, or when sign-in says the email isn't confirmed: offer to send the link again.
  const canResend = sentTo || (mode === "signin" && Boolean(signInState.unconfirmed) && sameEmail(signInState.email));
  const resendNote = resendState.message || resendState.error ? resendState : null;

  function choose(nextMode: Mode) {
    setMode(nextMode);
    setMismatch(false);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (mode === "signup" && submitter?.getAttribute("data-resend") === null && password !== confirm) {
      event.preventDefault();
      setMismatch(true);
    }
  }

  const action = mode === "signin" ? signInAction : mode === "signup" ? signUpAction : resetAction;
  const submitLabel = mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link";

  return (
    <form className="auth-form" action={action} onSubmit={onSubmit}>
      <input type="hidden" name="next" value={next} />
      {invite ? <input type="hidden" name="invite" value={invite} /> : null}

      {mode === "reset" ? (
        <div className="auth-reset-head">
          <h2>Reset your password</h2>
          <p>Enter your email and we&rsquo;ll send you a link to choose a new password.</p>
        </div>
      ) : (
        <div className="auth-tabs" role="tablist" aria-label="Account">
          <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "active" : ""} onClick={() => choose("signin")}>
            Sign in
          </button>
          <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "active" : ""} onClick={() => choose("signup")}>
            Create account
          </button>
        </div>
      )}

      <label className="field">
        <span>Work email</span>
        <input name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" />
      </label>

      {mode === "signin" ? (
        <div className="password-block">
          <PasswordField key="signin" label="Password" name="password" autoComplete="current-password" placeholder="Your password" />
          <button type="button" className="text-button auth-forgot" onClick={() => choose("reset")}>
            Forgot your password?
          </button>
        </div>
      ) : null}

      {mode === "signup" ? (
        <>
          <PasswordField
            key="signup"
            label="Password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(value) => {
              setPassword(value);
              if (mismatch && value === confirm) setMismatch(false);
            }}
          />
          <PasswordField
            label="Confirm password"
            name="confirm"
            autoComplete="new-password"
            placeholder="Type it again"
            value={confirm}
            onChange={(value) => {
              setConfirm(value);
              if (mismatch && value === password) setMismatch(false);
            }}
            invalid={mismatch}
            describedBy={mismatch ? "password-mismatch" : undefined}
          />
          {mismatch ? <p className="form-error" id="password-mismatch" role="alert">The two passwords don&rsquo;t match.</p> : null}
        </>
      ) : null}

      {state.error && !(canResend && resendNote) ? <p className="form-error" role="alert">{state.error}</p> : null}
      {state.message && !resendNote ? <p className="auth-message" role="status"><Icon name="mail" size={15} />{state.message}</p> : null}
      {canResend && resendNote?.message ? <p className="auth-message" role="status"><Icon name="mail" size={15} />{resendNote.message}</p> : null}
      {canResend && resendNote?.error ? <p className="form-error" role="alert">{resendNote.error}</p> : null}

      {canResend ? (
        <ActionButton className="button auth-submit" type="submit" formAction={resendAction} formNoValidate data-resend="" disabled={pending} busy={resending} busyLabel="Sending…">
          Send the link again
        </ActionButton>
      ) : null}

      {sentTo ? null : (
        <ActionButton className="button button-primary auth-submit" type="submit" disabled={pending} busy={pending && !resending} busyLabel={mode === "reset" ? "Sending reset link…" : signingUp ? "Creating account…" : "Signing in…"}>
          {submitLabel}<Icon name="arrowRight" size={16} />
        </ActionButton>
      )}

      {mode === "reset" ? (
        <button type="button" className="text-button auth-back" onClick={() => choose("signin")}>
          Back to sign in
        </button>
      ) : null}
    </form>
  );
}
