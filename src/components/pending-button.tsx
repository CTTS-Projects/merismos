"use client";

import { useFormStatus } from "react-dom";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { ActionButton } from "@/components/action-button";

type PendingButtonProps = Omit<ComponentPropsWithoutRef<"button">, "type"> & { pendingLabel: ReactNode };

export function PendingButton({ children, pendingLabel, disabled, name, value, ...props }: PendingButtonProps) {
  const { pending, data } = useFormStatus();
  const busy = pending && (!name || data?.get(name) === value);
  return (
    <ActionButton {...props} type="submit" busy={busy} busyLabel={pendingLabel} disabled={pending || disabled} name={name} value={value}>
      {children}
    </ActionButton>
  );
}
