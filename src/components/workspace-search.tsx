"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Icon } from "@/components/icon";
import { WorkspaceLink } from "@/components/workspace-link";
import { SEARCH_PAGES, searchWorkspace, type SearchResult } from "@/lib/workspace-search";

export function WorkspaceSearch({ dialogRef, canSearchFacts }: { dialogRef: RefObject<HTMLDialogElement | null>; canSearchFacts: boolean }) {
  const [query, setQuery] = useState("");
  const [factSearch, setFactSearch] = useState<{ query: string; facts: SearchResult[]; failed?: boolean } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = query.trim();
  const pages = term ? searchWorkspace(SEARCH_PAGES, term, 8) : SEARCH_PAGES.slice(0, 4);
  const searchFacts = canSearchFacts && term.length >= 2;
  const factResult = searchFacts && factSearch?.query === term ? factSearch : null;
  const waiting = searchFacts && !factResult;

  useEffect(() => {
    if (!searchFacts) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/workspace-search?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Fact search failed");
        const { facts } = (await response.json()) as { facts: SearchResult[] };
        if (!controller.signal.aborted) setFactSearch({ query: term, facts });
      } catch {
        if (!controller.signal.aborted) setFactSearch({ query: term, facts: [], failed: true });
      }
    }, 170);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchFacts, term]);

  function navigateResults(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
    const links = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>(".workspace-search-result")];
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === "Enter" && event.target === inputRef.current && links[0]) {
      event.preventDefault();
      links[0].click();
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && (event.target === inputRef.current || index >= 0)) {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? index + 1 : index < 0 ? links.length - 1 : index - 1;
      (links[next] ?? inputRef.current)?.focus();
    }
  }

  function renderResults(label: string, results: SearchResult[]) {
    return (
      <section className="workspace-search-group" aria-label={label}>
        <h3>{label}</h3>
        {results.map((result) => (
          <WorkspaceLink className="workspace-search-result" key={result.href} href={result.href} prefetch={false} onClick={() => dialogRef.current?.close()}>
            <span><strong>{result.title}</strong><small>{result.description}</small></span>
            <Icon name="arrowRight" size={16} />
          </WorkspaceLink>
        ))}
      </section>
    );
  }

  return (
    <dialog className="workspace-search" id="workspace-search" ref={dialogRef} aria-labelledby="workspace-search-title" onKeyDown={navigateResults} onClose={() => { setQuery(""); setFactSearch(null); }}>
      <div className="workspace-search-head">
        <h2 id="workspace-search-title">Search Merismos</h2>
        <button type="button" className="icon-button" aria-label="Close search" onClick={() => dialogRef.current?.close()}><Icon name="x" size={18} /></button>
      </div>
      <div className="workspace-search-field">
        <Icon name="search" size={18} />
        <input ref={inputRef} type="search" aria-label="Search tools, help and business facts" placeholder="Try “business facts” or “connect Google”" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={120} autoComplete="off" />
      </div>
      <div className="workspace-search-results">
        {pages.length > 0 ? renderResults(term ? "Tools and help" : "Quick links", pages) : null}
        {factResult && factResult.facts.length > 0 ? renderResults("Business facts", factResult.facts) : null}
        {waiting ? <p className="workspace-search-note" role="status">Searching business facts…</p> : null}
        {factResult?.failed ? <p className="workspace-search-note" role="status">Business facts couldn’t be loaded. Try again in a moment.</p> : null}
        {term && !pages.length && !waiting && !factResult?.failed && !factResult?.facts.length ? <p className="workspace-search-note" role="status">No matches. Try a tool name or a few words from a fact.</p> : null}
      </div>
    </dialog>
  );
}
