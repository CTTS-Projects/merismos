"use client";

import { ActionButton } from "@/components/action-button";
import { useActionState, useState } from "react";
import { updatePassword, type AuthState } from "@/app/actions/auth";
import { Icon } from "@/components/icon";
import { PasswordField } from "@/components/password-field";

export function NewPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [state, action, pending] = useActionState<AuthState, FormData>(updatePassword, {});

  return (
    <form
      className="auth-form"
      action={action}
      onSubmit={(event) => {
        if (password !== confirm) {
          event.preventDefault();
          setMismatch(true);
        }
      }}
    >
      <PasswordField label="New password" name="password" autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(value) => { setPassword(value); if (value === confirm) setMismatch(false); }} />
      <PasswordField label="Confirm password" name="confirm" autoComplete="new-password" placeholder="Type it again" value={confirm} onChange={(value) => { setConfirm(value); if (value === password) setMismatch(false); }} invalid={mismatch} describedBy={mismatch ? "new-password-mismatch" : undefined} />
      {mismatch ? <p className="form-error" id="new-password-mismatch" role="alert">The two passwords don&rsquo;t match.</p> : null}
      {state.error && !mismatch ? <p className="form-error" role="alert">{state.error}</p> : null}
      <ActionButton className="button button-primary auth-submit" type="submit" busy={pending} busyLabel="Saving…">
        Save new password <Icon name="arrowRight" size={16} />
      </ActionButton>
    </form>
  );
}
