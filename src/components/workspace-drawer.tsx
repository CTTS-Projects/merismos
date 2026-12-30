"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";

export function WorkspaceDrawer({ dialogRef, open, busy, onClose, children, footer, status }: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  open: boolean;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
  status?: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      closeRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [dialogRef, open]);

  return (
    <dialog
      ref={dialogRef}
      id="workspace-menu"
      className="workspace-drawer"
      aria-label="Workspace menu"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={(event) => { if (!busy && event.target === event.currentTarget) onClose(); }}
    >
      <div className="mobile-sidebar" inert={busy}>
        <header className="sidebar-head">
          <Logo onNavigate={onClose} />
          <button ref={closeRef} type="button" className="icon-button mobile-close" onClick={onClose} aria-label="Close menu">
            <Icon name="x" size={20} />
          </button>
        </header>
        <div className="drawer-scroll">
          {children}
        </div>
        {footer}
      </div>
      {status}
    </dialog>
  );
}
