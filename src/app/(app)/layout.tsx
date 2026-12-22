import { Fragment } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getProgress } from "@/lib/data/progress";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";
import { laterList, SETUP_LATER_COOKIE, setupActive } from "@/lib/setup";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (viewer.mode === "signed-out") redirect("/login");

  const integrations = integrationStatus();
  const workspaceId = viewer.mode === "live" ? viewer.workspace?.id ?? null : null;
  const progress = await getProgress(workspaceId);
  const later = laterList((await cookies()).get(SETUP_LATER_COOKIE)?.value);
  const setup = !(viewer.mode === "live" && viewer.setupNeeded) && setupActive(progress, later, workspaceId);

  return (
    <AppShell
      account={
        viewer.mode === "live"
          ? {
              email: viewer.user.email,
              workspaceName: viewer.workspace?.name ?? null,
              setupNeeded: viewer.setupNeeded,
              businesses: viewer.businesses.map((business) => ({ id: business.id, name: business.name })),
              currentId: workspaceId,
            }
          : null
      }
      aiReady={integrations.ai}
      progress={progress}
      setup={setup}
    >
      {/* A new key per business, so switching starts every page fresh: no half-filled form carries over. */}
      <Fragment key={workspaceId ?? "none"}>{children}</Fragment>
    </AppShell>
  );
}
