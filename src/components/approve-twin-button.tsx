"use client";

import { useState, useTransition } from "react";
import { approveTwin } from "@/app/actions/knowledge";
import { Icon } from "@/components/icon";

export function ApproveTwinButton({ twinId }: { twinId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <>
      <button
        className="button button-primary"
        disabled={pending}
        title={error || undefined}
        onClick={() =>
          startTransition(async () => {
            const result = await approveTwin(twinId);
            setError(result.ok ? "" : result.error);
          })
        }
      >
        {pending ? "Approving…" : <><Icon name="check" size={15} />{error ? "Try again" : "Approve this version"}</>}
      </button>
      {error ? <span className="sr-only" role="alert">{error}</span> : null}
    </>
  );
}
