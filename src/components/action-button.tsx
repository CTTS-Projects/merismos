import type { ComponentPropsWithoutRef, ReactNode } from "react";

type ActionButtonProps = ComponentPropsWithoutRef<"button"> & {
  busy: boolean;
  busyLabel: ReactNode;
};

export function ActionButton({ busy, busyLabel, children, disabled, type = "button", ...props }: ActionButtonProps) {
  return (
    <button {...props} type={type} disabled={disabled || busy} aria-busy={busy || undefined}>
      {busy ? <><span className="button-spinner" aria-hidden="true" />{busyLabel}</> : children}
    </button>
  );
}
