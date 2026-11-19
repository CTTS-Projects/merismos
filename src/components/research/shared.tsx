"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusPill } from "@/components/primitives";
import type { RunMeta } from "@/lib/research/types";

export const pct = (value: number) => `${Math.round(value * 100)}%`;

const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** One line under every result: live or sample, saved or not, and what it cost. */
export function RunMetaLine({ meta, extra }: { meta: RunMeta; extra?: string }) {
  const parts = [
    meta.mode === "live" ? `Run ${dateTime.format(new Date(meta.createdAt))}` : "Sample output: add a Claude API key for real results",
    extra,
    meta.usage ? `${(meta.usage.inputTokens + meta.usage.outputTokens).toLocaleString("en-GB")} tokens${meta.usage.searches ? `, ${meta.usage.searches} searches` : ""} · $${meta.usage.costUsd.toFixed(2)}` : null,
    meta.saved ? "Saved to your workspace" : meta.saveNote ?? null,
  ].filter(Boolean);
  return (
    <p className="run-meta">
      <StatusPill label={meta.mode === "live" ? "Live" : "Sample"} tone={meta.mode === "live" ? "accent" : "neutral"} />
      <span>{parts.join(" · ")}</span>
    </p>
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
    <span className="quote-status ok" title="Found word for word in the source"><Icon name="check" size={13} />Quote found</span>
  ) : (
    <span className="quote-status" title="Not found word for word in the source, so it can't be used as evidence"><Icon name="alert" size={13} />Not found</span>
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
