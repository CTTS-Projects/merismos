"use client";

import { useState, useTransition } from "react";
import { joinBusiness } from "@/app/actions/business";
import { Icon } from "@/components/icon";

export function JoinButton({ token, business }: { token: string; business: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="button button-primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            // On success the action opens the business; it only returns on a problem.
            const result = await joinBusiness(token);
            if (!result.ok) setError(result.error);
          })
        }
      >
        {pending ? "Joining…" : `Join ${business}`}
        {pending ? null : <Icon name="arrowRight" size={16} />}
      </button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </>
  );
}
