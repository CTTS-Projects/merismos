import type { Metadata } from "next";
import { after } from "next/server";
import { AgentPanel, type AgentPanelProps } from "@/components/agent/agent-panel";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { refreshRepliesIfStale } from "@/lib/agent/run";
import { parseRules } from "@/lib/agent/rules";
import { sampleLastRun, sampleTasks } from "@/lib/agent/samples";
import { getAgentState, listTasks } from "@/lib/data/agent";
import { connectionSummaries } from "@/lib/data/connections";
import { getViewer } from "@/lib/data/viewer";
import { DB_UPDATE_NEEDED } from "@/lib/db-update";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NeedsBusiness } from "@/components/needs-business";
import { showExamples } from "@/lib/env";

export const metadata: Metadata = { title: "Agent" };

const AD_PLATFORMS = ["meta", "google", "tiktok", "x", "linkedin", "microsoft"] as const;

export default async function AgentPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  if (viewer.mode === "live" && !workspace && !showExamples(true)) return <NeedsBusiness title="Agent" description="It reads your replies and watches your ads every morning and afternoon, and asks you before anything it isn't allowed to do on its own." />;
  const supabase = workspace ? await createSupabaseServerClient() : null;
  let props: AgentPanelProps;
  let setupNeeded = false;

  if (workspace && supabase) {
    const [state, open, recent, connections] = await Promise.all([
      getAgentState(supabase, workspace.id),
      listTasks(supabase, workspace.id, { status: "waiting", limit: 100 }),
      listTasks(supabase, workspace.id, { status: ["done", "dismissed", "failed"], limit: 30 }),
      connectionSummaries(supabase, workspace.id),
    ]);
    setupNeeded = state.setupNeeded;
    if (state.enabled && !state.setupNeeded) after(() => refreshRepliesIfStale(workspace));
    const now = Date.now();
    props = {
      live: true,
      enabled: state.enabled,
      rules: state.rules,
      lastRun: state.lastRun,
      waiting: open.filter((task) => !task.dueAt || Date.parse(task.dueAt) <= now).sort((a, b) => (a.area === b.area ? b.createdAt.localeCompare(a.createdAt) : a.area === "outreach" ? -1 : 1)),
      upcoming: open.filter((task) => task.dueAt && Date.parse(task.dueAt) > now).sort((a, b) => a.dueAt!.localeCompare(b.dueAt!)),
      recent,
      connected: { outreach: connections.instantly?.status === "active", ads: AD_PLATFORMS.filter((platform) => connections[platform]?.accountChosen).length },
    };
  } else {
    const sample = sampleTasks();
    props = { live: false, enabled: true, rules: parseRules(null), lastRun: sampleLastRun(), ...sample, connected: { outreach: true, ads: 2 } };
  }

  return (
    <div className="page research-page agent-page">
      <PageHeader title="Agent" description="It reads your replies and watches your ads every morning and afternoon, does the routine work, and asks you about the rest. You decide what it may do on its own." />
      {!props.live ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>This is an example.</strong> Sign in, then connect your ads or Instantly, and the agent starts on its next run.</span></div>
      ) : null}
      {setupNeeded ? <div className="inline-notice strong" role="alert"><Icon name="alert" size={15} /><span>{DB_UPDATE_NEEDED}</span></div> : null}
      <AgentPanel {...props} />
    </div>
  );
}
