"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import type { RunMeta } from "@/lib/research/types";

export const pct = (value: number) => `${Math.round(value * 100)}%`;

const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** One short line under every result: example or real, when, cost, saved. */
export function RunMetaLine({ meta, extra }: { meta: RunMeta; extra?: string }) {
  const parts =
    meta.mode === "live"
      ? [`Done ${dateTime.format(new Date(meta.createdAt))}`, extra, meta.usage ? `cost $${meta.usage.costUsd.toFixed(2)}` : null, meta.saved ? "saved" : meta.saveNote ?? null]
      : ["Example results. Add your Claude key to see your own."];
  return (
    <p className="run-meta">
      {meta.mode === "live" ? null : <StatusPill label="Example" tone="neutral" />}
      <span>{parts.filter(Boolean).join(" · ")}</span>
    </p>
  );
}

/** "Show all" toggle for long lists: shows the first few, the rest on request. */
export function ShowAllButton({ total, shown, open, onToggle }: { total: number; shown: number; open: boolean; onToggle: () => void }) {
  if (total <= shown) return null;
  return (
    <button type="button" className="show-all" onClick={onToggle}>
      {open ? "Show fewer" : `Show all ${total}`}
      <Icon name="chevronDown" size={14} />
    </button>
  );
}

export function Progress({ message }: { message: string }) {
  return (
    <p className="run-progress" role="status">
      <span className="run-progress-mark" aria-hidden="true" />
      {message}
    </p>
  );
}

export function QuoteMark({ verified }: { verified: boolean }) {
  return verified ? (
    <span className="quote-status ok" title="Found word for word in the source"><Icon name="check" size={13} />Checked</span>
  ) : (
    <span className="quote-status" title="These exact words weren't found in the source, so they won't be used"><Icon name="alert" size={13} />Couldn&rsquo;t check</span>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="button button-small"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        });
      }}
    >
      <Icon name={copied ? "check" : "copy"} size={14} />
      {copied ? "Copied" : label}
    </button>
  );
}

export function Bar({ value, label }: { value: number; label?: string }) {
  return (
    <span className="meter" aria-label={label ?? pct(value)}>
      <span style={{ width: `${Math.max(2, Math.min(100, value * 100))}%` }} />
    </span>
  );
}
