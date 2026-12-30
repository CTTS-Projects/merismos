"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { LoadingMark } from "@/components/workspace-loader";

export function WorkspaceLink({ children, ...props }: ComponentProps<typeof Link>) {
  return <Link {...props}>{children}<NavigationStatus /></Link>;
}

function NavigationStatus() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return createPortal(<div className="workspace-nav-progress" role="status"><LoadingMark /><span className="sr-only">Loading page…</span></div>, document.body);
}
