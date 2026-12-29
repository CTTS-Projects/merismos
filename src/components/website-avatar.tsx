"use client";

import { useState, type ReactNode } from "react";
import { initials } from "@/lib/business";
import { websiteAvatarUrl } from "@/lib/website-avatar";

export function WebsiteAvatar({ name, domain, fallback, className }: {
  name: string;
  domain?: string | null;
  fallback?: ReactNode;
  className?: string;
}) {
  const src = websiteAvatarUrl(domain);
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  return (
    <span className={`website-avatar ${className ?? ""}`.trim()} aria-hidden="true">
      {fallback ?? initials(name)}
      {src && failed !== src ? (
        <img
          key={src}
          alt=""
          src={src}
          width={32}
          height={32}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={loaded === src ? "is-loaded" : undefined}
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
        />
      ) : null}
    </span>
  );
}
