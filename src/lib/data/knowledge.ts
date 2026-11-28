import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAnswersSource } from "@/lib/analysis/answers";
import type { ClaimCategory } from "@/lib/analysis/types";

export type TwinRecord = {
  id: string;
  version: number;
  status: "draft" | "approved" | "superseded";
  companyName: string;
  summary: string | null;
  positioning: string | null;
  primaryBuyer: string | null;
  problem: string | null;
  outcome: string | null;
  salesMotion: string | null;
  neverClaim: string[];
  approvedAt: string | null;
  createdAt: string;
  /** Built from the owner's answers because the business has no website. */
  fromAnswers?: boolean;
};

export type ClaimRecord = {
  id: string;
  statement: string;
  category: ClaimCategory;
  status: "approved" | "inferred" | "disputed" | "expired";
  confidence: number;
  quote: string | null;
  quoteVerified: boolean;
  source: { url: string; title: string | null; fetchedAt: string } | null;
};

export type SegmentRecord = { id: string; name: string; fit: number; reason: string | null; angle: string | null };

export type KnowledgeData = {
  twin: TwinRecord;
  /** When the twin shown is a draft, the version that stays active until it's approved. */
  activeVersion: number | null;
  claims: ClaimRecord[];
  segments: SegmentRecord[];
};

/** The newest Business Twin version (draft or approved) with its claims, so you review what you approve. */
export async function getKnowledge(workspaceId: string, client?: SupabaseClient): Promise<KnowledgeData | null> {
  const supabase = client ?? (await createSupabaseServerClient());
  if (!supabase) return null;

  const { data: twins } = await supabase
    .from("business_twins")
    .select("*, analyses(url)")
    .eq("workspace_id", workspaceId)
    .neq("status", "superseded")
    .order("version", { ascending: false })
    .limit(10);
  if (!twins || twins.length === 0) return null;

  const shown = twins[0];
  const approved = twins.find((row) => row.status === "approved");
  const activeVersion = shown.status === "draft" && approved ? (approved.version as number) : null;

  const [{ data: claims }, { data: segments }] = await Promise.all([
    supabase
      .from("claims")
      .select("id, statement, category, status, confidence, quote, quote_verified, sources(url, title, fetched_at)")
      .eq("twin_id", shown.id)
      .order("quote_verified", { ascending: false })
      .order("confidence", { ascending: false }),
    supabase.from("segments").select("id, name, fit, reason, angle").eq("twin_id", shown.id).order("fit", { ascending: false }),
  ]);

  return {
    twin: {
      id: shown.id,
      version: shown.version,
      status: shown.status,
      companyName: shown.company_name,
      summary: shown.summary,
      positioning: shown.positioning,
      primaryBuyer: shown.primary_buyer,
      problem: shown.problem,
      outcome: shown.outcome,
      salesMotion: shown.sales_motion,
      neverClaim: shown.never_claim ?? [],
      approvedAt: shown.approved_at,
      createdAt: shown.created_at,
      fromAnswers: isAnswersSource((Array.isArray(shown.analyses) ? shown.analyses[0] : shown.analyses)?.url),
    },
    activeVersion,
    claims: (claims ?? []).map((row) => {
      const source = Array.isArray(row.sources) ? row.sources[0] : row.sources;
      return {
        id: row.id,
        statement: row.statement,
        category: row.category,
        status: row.status,
        confidence: row.confidence,
        quote: row.quote,
        quoteVerified: row.quote_verified,
        source: source ? { url: source.url, title: source.title, fetchedAt: source.fetched_at } : null,
      };
    }),
    segments: (segments ?? []) as SegmentRecord[],
  };
}
