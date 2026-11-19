import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus } from "@/lib/env";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (viewer.mode === "signed-out") redirect("/login");

  const integrations = integrationStatus();
  const connected = Object.values(integrations).filter(Boolean).length;

  return (
    <AppShell
      account={
        viewer.mode === "live"
          ? { email: viewer.user.email, workspaceName: viewer.workspace?.name ?? null, setupNeeded: viewer.setupNeeded }
          : null
      }
      connected={connected}
      totalConnections={Object.keys(integrations).length}
      liveAnalysis={integrations.anthropic}
    >
      {children}
    </AppShell>
  );
}
