import type { Metadata } from "next";
import { BrandKitEditor } from "@/components/brand/brand-kit-editor";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/primitives";
import { PALETTES, emptyKit, type BrandKit } from "@/lib/brand/rules";
import { brandKitOrEmpty } from "@/lib/brand/store";
import { getViewer } from "@/lib/data/viewer";
import { integrationStatus, showExamples } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NeedsBusiness } from "@/components/needs-business";

export const metadata: Metadata = { title: "Brand kit" };

function exampleKit(): BrandKit {
  return {
    ...emptyKit(),
    colours: PALETTES[0].colours,
    fonts: { heading: "Inter", body: "Inter" },
    voice: { summary: "Plain and warm, like a helpful expert talking to a busy owner.", traits: ["plain", "warm", "direct"], use: ["your numbers", "one click", "in plain words"], avoid: ["hype words like revolutionary", "exclamation marks"], examples: ["See what each campaign costs, and what to do about it."] },
  };
}

export default async function BrandPage() {
  const viewer = await getViewer();
  const workspace = viewer.mode === "live" ? viewer.workspace : null;
  if (viewer.mode === "live" && !workspace && !showExamples(true)) return <NeedsBusiness title="Brand kit" description="Your colours, fonts, logo and tone of voice, in one place." />;
  const supabase = workspace ? await createSupabaseServerClient() : null;
  const kit = workspace && supabase ? await brandKitOrEmpty(supabase, workspace.id) : exampleKit();
  return (
    <div className="page research-page">
      <PageHeader title="Brand kit" description="Your colours, fonts, logo and tone of voice, in one place. Merismos uses them everywhere it makes something for you." />
      {!workspace ? (
        <div className="inline-notice" role="status"><Icon name="layers" size={15} /><span><strong>This is an example.</strong> Sign in to set up your own brand.</span></div>
      ) : null}
      <BrandKitEditor initial={kit} live={Boolean(workspace)} aiReady={integrationStatus().ai} domain={workspace?.domain ?? null} company={workspace?.name ?? "Acme Studio"} />
    </div>
  );
}
