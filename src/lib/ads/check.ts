import type { SupabaseClient } from "@supabase/supabase-js";
import { CryptoKeyError } from "@/lib/crypto";
import { getConnection, markExpired, type Connection } from "@/lib/data/connections";
import { HubSpotError, salesSummary } from "@/lib/sales/hubspot";
import { hubspotTokenFor } from "@/lib/sales/hubspot-auth";
import { auditCampaigns, summarise } from "./audit.ts";
import { campaignsWithStats, MetaError, metaApp } from "./meta.ts";
import type { AdsCheck } from "./types.ts";

/** Everything the Ads screen needs about Meta, in one of a few plain states. */
export type AdsState =
  | { state: "not-set-up" }
  | { state: "needs-migration" }
  | { state: "not-connected" }
  | { state: "choose-account"; connection: Connection }
  | { state: "expired"; connection: Connection; message: string }
  | { state: "error"; connection: Connection; message: string }
  | { state: "ok"; connection: Connection; check: AdsCheck };

export function moneyFormatter(currency: string): (amount: number) => string {
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2, minimumFractionDigits: 0 });
  return (amount: number) => format.format(amount);
}

export async function metaAdsState(supabase: SupabaseClient, workspaceId: string, days = 30): Promise<AdsState> {
  if (!metaApp()) return { state: "not-set-up" };
  let found;
  try {
    found = await getConnection(supabase, workspaceId, "meta");
  } catch (error) {
    if (error instanceof CryptoKeyError) return { state: "not-connected" };
    throw error;
  }
  if (!found.connection) return found.setupNeeded ? { state: "needs-migration" } : { state: "not-connected" };
  const { connection, token } = found;
  if (connection.status === "expired") return { state: "expired", connection, message: "Your Facebook connection has expired." };
  if (!connection.accountId) return { state: "choose-account", connection };

  const currency = connection.currency ?? "USD";
  try {
    const campaigns = await campaignsWithStats(token, connection.accountId, currency, days);
    let sales: AdsCheck["sales"] = null;
    let salesNote: string | undefined;
    try {
      const hubspot = await hubspotTokenFor(supabase, workspaceId);
      if (hubspot) sales = await salesSummary(hubspot, days);
    } catch (error) {
      salesNote = error instanceof HubSpotError || error instanceof CryptoKeyError ? error.message : "Couldn't read HubSpot.";
      if (!(error instanceof HubSpotError || error instanceof CryptoKeyError)) console.error("[ads/check] hubspot", error);
    }
    return {
      state: "ok",
      connection,
      check: {
        mode: "live",
        platform: "meta",
        accountId: connection.accountId,
        accountName: connection.accountName ?? connection.accountId,
        currency,
        days,
        checkedAt: new Date().toISOString(),
        campaigns,
        summary: summarise(campaigns),
        findings: auditCampaigns(campaigns, moneyFormatter(currency)),
        sales,
        salesNote,
      },
    };
  } catch (error) {
    if (error instanceof MetaError && error.expired) {
      await markExpired(supabase, workspaceId, "meta");
      return { state: "expired", connection, message: error.message };
    }
    if (error instanceof MetaError) return { state: "error", connection, message: error.message };
    throw error;
  }
}
