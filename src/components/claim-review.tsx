"use client";

import { useActionState } from "react";
import { setClaimStatus, type ActionResult } from "@/app/actions/knowledge";
import { Icon } from "@/components/icon";
import { PendingButton } from "@/components/pending-button";

type ClaimAction = { status: "approved" | "disputed" | "inferred"; label: string };

export function ClaimReview({ claimId, actions }: { claimId: string; actions: ClaimAction[] }) {
  const [result, action] = useActionState<ActionResult | null, FormData>(setClaimStatus, null);

  return (
    <form action={action}>
      <input type="hidden" name="claimId" value={claimId} />
      <div className="claim-actions">
        {actions.map(({ status, label }) => (
          <PendingButton key={status} name="status" value={status} className={status === "approved" ? "button button-small button-primary" : "button button-small"} pendingLabel="Saving…">
            {status === "approved" ? <Icon name="check" size={13} /> : null}{label}
          </PendingButton>
        ))}
      </div>
      {result && !result.ok ? <p className="form-error" role="alert">{result.error}</p> : null}
    </form>
  );
}
