"use client";

import { useFormStatus } from "react-dom";
import { Icon } from "@/components/icon";

/** A form's main button that says it's working while the form is sending. */
export function PendingButton({ label, pendingLabel = "Working…" }: { label: string; pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="button button-primary auth-submit" type="submit" disabled={pending}>
      {pending ? pendingLabel : label}
      {pending ? null : <Icon name="arrowRight" size={16} />}
    </button>
  );
}
