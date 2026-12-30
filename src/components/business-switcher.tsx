"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { addBusiness, type AddBusinessState } from "@/app/actions/business";
import { Icon } from "@/components/icon";
import { WebsiteAvatar } from "@/components/website-avatar";
import { WorkspaceLink } from "@/components/workspace-link";
import { LoadingMark } from "@/components/workspace-loader";
import { MAX_BUSINESSES } from "@/lib/business";

export type SwitcherBusiness = { id: string; name: string; domain: string | null };

/**
 * The business name at the top of the menu. Pressing it lists every business
 * in the account, to switch to, and "Add a business".
 */
export function BusinessSwitcher({ businesses, currentId, pendingId, onPick, onDone }: {
  businesses: SwitcherBusiness[];
  currentId: string | null;
  pendingId: string | null;
  onPick: (business: SwitcherBusiness, onResult: (error?: string) => void) => void;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, add, addPending] = useActionState<AddBusinessState, FormData>(addBusiness, {});
  const listId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const current = businesses.find((business) => business.id === currentId) ?? businesses[0] ?? null;
  const name = current?.name ?? "Your business";

  useEffect(() => {
    if (adding) nameRef.current?.focus();
  }, [adding]);

  function close() {
    setOpen(false);
    setAdding(false);
    setError(null);
  }

  // Escape closes the list wherever focus is.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      setAdding(false);
      setError(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function pick(business: SwitcherBusiness) {
    if (business.id === current?.id) return close();
    setError(null);
    onPick(business, (failure) => {
      if (failure) return setError(failure);
      close();
    });
  }

  return (
    <div className="business-switch">
      <button
        type="button"
        className="business-current"
        aria-expanded={open}
        aria-controls={listId}
        disabled={Boolean(pendingId)}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <WebsiteAvatar name={name} domain={current?.domain} className="workspace-monogram" />
        <span className="workspace-copy">
          <strong>{name}</strong>
          <small>{businesses.length > 1 ? `Switch business · ${businesses.length}` : "Switch or add a business"}</small>
        </span>
        <Icon name="chevronDown" size={16} />
      </button>

      {open ? (
        <div className="business-menu" id={listId}>
          <ul aria-label="Your businesses">
            {businesses.map((business) => {
              const isCurrent = business.id === current?.id;
              return (
                <li key={business.id}>
                  <button
                    type="button"
                    className="business-option"
                    aria-current={isCurrent ? "true" : undefined}
                    disabled={Boolean(pendingId) || addPending}
                    aria-busy={pendingId === business.id || undefined}
                    onClick={() => pick(business)}
                  >
                    <WebsiteAvatar name={business.name} domain={business.domain} className="business-option-avatar" />
                    <span>{business.name}</span>
                    {isCurrent ? <Icon name="check" size={15} strokeWidth={2.4} /> : pendingId === business.id ? <LoadingMark /> : null}
                  </button>
                </li>
              );
            })}
          </ul>

          <WorkspaceLink href="/business" className="business-option business-settings-link" onNavigate={() => { close(); if (location.pathname === "/business") onDone(); }}>
            <Icon name="settings" size={15} />
            <span>Business settings and people</span>
          </WorkspaceLink>

          {adding ? (
            <form className="business-add" action={add}>
              <label htmlFor={`${listId}-name`}>Name of the new business</label>
              <input
                ref={nameRef}
                id={`${listId}-name`}
                name="name"
                defaultValue={added.name ?? ""}
                maxLength={80}
                autoComplete="organization"
                required
              />
              {added.error ? <p className="business-error" role="alert">{added.error}</p> : null}
              <div className="business-add-actions">
                <button type="submit" className="business-add-go" disabled={addPending}>{addPending ? "Adding…" : "Add business"}</button>
                <button type="button" className="business-add-cancel" onClick={() => setAdding(false)}>Cancel</button>
              </div>
            </form>
          ) : businesses.length < MAX_BUSINESSES ? (
            <button type="button" className="business-option business-new" onClick={() => setAdding(true)}>
              <Icon name="plus" size={15} />
              <span>Add a business</span>
            </button>
          ) : (
            <p className="business-note">You have {MAX_BUSINESSES} businesses, the most one account can hold.</p>
          )}
          {error ? <p className="business-error" role="alert">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
