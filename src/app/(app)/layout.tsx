import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getProgress } from "@/lib/data/progress";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (viewer.mode === "signed-out") redirect("/login");

  const integrations = integrationStatus();
  const workspaceId = viewer.mode === "live" ? viewer.workspace?.id ?? null : null;
  const progress = await getProgress(workspaceId);

  return (
    <AppShell
      account={
        viewer.mode === "live"
          ? { email: viewer.user.email, workspaceName: viewer.workspace?.name ?? null, setupNeeded: viewer.setupNeeded }
          : null
      }
      claudeReady={integrations.anthropic}
      progress={progress}
    >
      {children}
    </AppShell>
  );
}
