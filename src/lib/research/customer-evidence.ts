import type { CustomerDraft } from "./customers.ts";
import type { CustomerResearch, CustomerTheme, EvidenceItem, EvidenceQuote } from "./types.ts";

function containsExactWords(text: string, words: string): boolean {
  if (!words) return false;
  const escaped = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const start = /^[\p{L}\p{N}]/u.test(words) ? "(?<![\\p{L}\\p{N}])" : "";
  const end = /[\p{L}\p{N}]$/u.test(words) ? "(?![\\p{L}\\p{N}])" : "";
  return new RegExp(`${start}${escaped}${end}`, "u").test(text);
}

export function finalizeCustomers(draft: CustomerDraft, items: EvidenceItem[], total: number, sources: CustomerResearch["sources"]): Omit<CustomerResearch, "mode" | "createdAt" | "saved"> {
  const byId = new Map(items.map((item) => [item.id, item]));

  function quoteOf(itemId: string, raw: string): EvidenceQuote | null {
    const item = byId.get(itemId);
    const quote = raw.trim();
    if (!item || quote.split(/\s+/).length < 6 || !containsExactWords(item.text, quote)) return null;
    return { itemId, source: item.source, quote, verified: true };
  }

  function themes(list: CustomerDraft["complaints"]): CustomerTheme[] {
    return list.map((raw) => {
      const ids = new Set(raw.itemIds.filter((id) => byId.has(id)));
      const quotes = raw.quotes.map(({ itemId, quote }) => ids.has(itemId) ? quoteOf(itemId, quote) : null);
      return {
        title: raw.title.trim(),
        summary: raw.summary.trim(),
        mentions: ids.size,
        share: items.length ? ids.size / items.length : 0,
        quotes: quotes.filter((quote) => quote !== null).slice(0, 3),
      };
    }).filter((theme) => theme.mentions > 0).sort((a, b) => b.mentions - a.mentions).slice(0, 10);
  }

  return {
    itemsRead: items.length,
    itemsTotal: total,
    sources,
    complaints: themes(draft.complaints),
    reasonsToBuy: themes(draft.reasonsToBuy),
    phrases: [...new Set(draft.phrases.map((phrase) => phrase.trim()))]
      .filter((phrase) => items.some((item) => containsExactWords(item.text, phrase))).slice(0, 20),
    hooks: draft.hooks.flatMap((hook) => {
      const quote = quoteOf(hook.itemId, hook.quote);
      return quote && hook.text.trim() ? [{ text: hook.text.trim(), theme: hook.theme.trim(), quote }] : [];
    }).slice(0, 50),
  };
}

/** Saved runs created before quote filtering may still contain rejected evidence. */
export function filterSavedCustomerEvidence(result: CustomerResearch): CustomerResearch {
  const verified = (theme: CustomerTheme) => ({ ...theme, quotes: theme.quotes.filter((quote) => quote.verified) });
  return {
    ...result,
    complaints: result.complaints.map(verified),
    reasonsToBuy: result.reasonsToBuy.map(verified),
    hooks: result.hooks.filter((hook) => hook.quote?.verified),
  };
}
