"use client";

import { useState, type ReactNode } from "react";
import { initials } from "@/lib/business";
import { websiteAvatarUrl } from "@/lib/website-avatar";

type AvatarProps = {
  name: string;
  domain?: string | null;
  fallback?: ReactNode;
  className?: string;
};

export function WebsiteAvatar({ name, domain, fallback, className }: AvatarProps) {
  const src = websiteAvatarUrl(domain);
  return <AvatarImage key={src} src={src} className={className}>{fallback ?? initials(name)}</AvatarImage>;
}

function AvatarImage({ src, className, children }: { src: string | null; className?: string; children: ReactNode }) {
  const [state, setState] = useState<"loading" | "visible" | "failed">("loading");
  const visible = state === "visible";
  return (
    <span className={["website-avatar", className, visible && "has-image"].filter(Boolean).join(" ")} aria-hidden="true">
      {visible ? null : children}
      {src && state !== "failed" ? (
        <img
          alt=""
          src={src}
          width={32}
          height={32}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setState("visible")}
          onError={() => setState("failed")}
        />
      ) : null}
    </span>
  );
}
