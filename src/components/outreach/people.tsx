"use client";

import { useState, useTransition } from "react";
import { findPeople, getEmails } from "@/app/actions/outreach";
import { Icon } from "@/components/icon";
import { COMPANY_SIZES, MAX_LOOKUP, MAX_PEOPLE, parseList, SENIORITIES } from "@/lib/outreach/checks";
import { SAMPLE_FOUND } from "@/lib/outreach/samples";
import type { FoundPerson, PeopleFilters, Prospect } from "@/lib/outreach/types";

/** Step 1: who to email. Find people in Apollo, or paste your own list. */

const split = (text: string) => text.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 10);

function exampleProspects(found: FoundPerson[]): Prospect[] {
  return found.map((person) => ({
    email: `${person.firstName.toLowerCase()}@${person.company.toLowerCase().replace(/[^a-z]+/g, "")}.example`,
    firstName: person.firstName,
    lastName: person.lastName.replace(/\*+/g, "").slice(0, 1) + "…",
    company: person.company,
    website: "",
    title: person.title,
    source: "apollo",
  }));
}

export function PeopleStep({ live, apollo, buyer, people, onAdd, onRemove, onClear }: { live: boolean; apollo: boolean; buyer: string; people: Prospect[]; onAdd: (people: Prospect[]) => string; onRemove: (email: string) => void; onClear: () => void }) {
  const [mode, setMode] = useState<"find" | "paste">(apollo || !live ? "find" : "paste");
  const [titles, setTitles] = useState("");
  const [locations, setLocations] = useState("");
  const [keywords, setKeywords] = useState("");
  const [seniorities, setSeniorities] = useState<string[]>([]);
  const [sizes, setSizes] = useState<string[]>([]);
  const [found, setFound] = useState<FoundPerson[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [ticked, setTicked] = useState<string[]>([]);
  const [pasted, setPasted] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [pending, startTransition] = useTransition();

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  const filters = (): PeopleFilters => ({ titles: split(titles), seniorities, locations: split(locations), sizes, keywords: keywords.trim() });

  function search(nextPage: number) {
    startTransition(async () => {
      setMessage(null);
      if (!live) {
        setFound(SAMPLE_FOUND);
        setTotal(1842);
        setPage(1);
        setTicked(SAMPLE_FOUND.map((person) => person.id));
        setMessage({ ok: true, text: "Example results: sign in and connect Apollo to search for real." });
        return;
      }
      const result = await findPeople(filters(), nextPage);
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }
      setFound(result.data.people);
      setTotal(result.data.total);
      setPage(nextPage);
      setTicked(result.data.people.filter((person) => person.hasEmail).map((person) => person.id));
      setMessage({ ok: true, text: result.message });
    });
  }

  function lookUp() {
    const chosen = ticked.slice(0, MAX_LOOKUP);
    startTransition(async () => {
      if (!live) {
        const added = onAdd(exampleProspects((found ?? []).filter((person) => chosen.includes(person.id))));
        setMessage({ ok: true, text: `Example only. ${added}` });
        setFound(null);
        return;
      }
      const result = await getEmails(chosen);
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }
      const added = onAdd(result.data.people);
      setMessage({ ok: true, text: `${result.message} ${added}` });
      setFound(null);
      setTicked([]);
    });
  }

  function addPasted() {
    const parsed = parseList(pasted);
    if (!parsed.people.length) {
      setMessage({ ok: false, text: "No email addresses found. Paste one person per line, or a CSV with an \"email\" column." });
      return;
    }
    const added = onAdd(parsed.people);
    setMessage({ ok: true, text: `${added}${parsed.skipped ? ` Skipped ${parsed.skipped} line${parsed.skipped === 1 ? "" : "s"} without an email.` : ""}` });
    setPasted("");
  }

  const shown = showAll ? people : people.slice(0, 8);

  return (
    <div className="step-body">
      <div className="segment-tabs" role="tablist" aria-label="How to add people">
        <button type="button" role="tab" aria-selected={mode === "find"} className={mode === "find" ? "active" : ""} onClick={() => setMode("find")}>Find people</button>
        <button type="button" role="tab" aria-selected={mode === "paste"} className={mode === "paste" ? "active" : ""} onClick={() => setMode("paste")}>Paste my own list</button>
      </div>

      {mode === "find" ? (
        live && !apollo ? (
          <p className="muted">Connect Apollo above to search for people, or paste your own list instead.</p>
        ) : (
          <>
            {buyer ? <p className="muted">Your buyer, from Your business: {buyer}</p> : null}
            <div className="filter-row">
              <label className="field field-grow">
                <span>Job titles <em>(separate with commas)</em></span>
                <input value={titles} maxLength={400} placeholder="e.g. founder, head of marketing" onChange={(event) => setTitles(event.target.value)} />
              </label>
              <label className="field field-grow">
                <span>Where they are <em>(optional)</em></span>
                <input value={locations} maxLength={400} placeholder="e.g. London, United Kingdom" onChange={(event) => setLocations(event.target.value)} />
              </label>
            </div>
            <fieldset className="filter-group">
              <legend>Seniority <em>(optional)</em></legend>
              <div className="toggle-chips">
                {SENIORITIES.map((item) => (
                  <button key={item.value} type="button" className={seniorities.includes(item.value) ? "toggle-chip is-on" : "toggle-chip"} aria-pressed={seniorities.includes(item.value)} onClick={() => setSeniorities(toggle(seniorities, item.value))}>
                    {seniorities.includes(item.value) ? <Icon name="check" size={13} strokeWidth={2.6} /> : null}{item.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="filter-group">
              <legend>Company size <em>(people, optional)</em></legend>
              <div className="toggle-chips">
                {COMPANY_SIZES.map((item) => (
                  <button key={item.value} type="button" className={sizes.includes(item.value) ? "toggle-chip is-on" : "toggle-chip"} aria-pressed={sizes.includes(item.value)} onClick={() => setSizes(toggle(sizes, item.value))}>
                    {sizes.includes(item.value) ? <Icon name="check" size={13} strokeWidth={2.6} /> : null}{item.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="filter-row">
              <label className="field field-grow">
                <span>What their company does <em>(optional)</em></span>
                <input value={keywords} maxLength={120} placeholder="e.g. marketing agency" onChange={(event) => setKeywords(event.target.value)} />
              </label>
              <button type="button" className="button" onClick={() => search(1)} disabled={pending}><Icon name="search" size={15} />{pending && !found ? "Searching…" : "Search"}</button>
            </div>

            {found ? (
              found.length ? (
                <div className="found-people">
                  <div className="found-people-head">
                    <span className="muted">{total.toLocaleString("en")} match. Page {page}. Only people with a verified email are shown.</span>
                    <button type="button" className="text-button" onClick={() => setTicked(ticked.length === found.length ? [] : found.map((person) => person.id))}>{ticked.length === found.length ? "Untick all" : "Tick all"}</button>
                  </div>
                  <ul className="suggestion-list">
                    {found.map((person) => (
                      <li key={person.id}>
                        <label className={ticked.includes(person.id) ? "is-on" : ""}>
                          <input type="checkbox" checked={ticked.includes(person.id)} onChange={() => setTicked(toggle(ticked, person.id))} />
                          <span>
                            <strong>{person.firstName} {person.lastName}</strong>
                            <small>{[person.title, person.company].filter(Boolean).join(" · ")}</small>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <div className="tool-actions">
                    <button type="button" className="button button-primary" onClick={lookUp} disabled={pending || ticked.length === 0}>
                      {pending ? "Getting emails…" : `Get emails for ${Math.min(ticked.length, MAX_LOOKUP)} ${ticked.length === 1 ? "person" : "people"}`}
                    </button>
                    {total > page * 25 ? <button type="button" className="button button-small" onClick={() => search(page + 1)} disabled={pending}>Next page</button> : null}
                    <span className="muted">Uses about one Apollo credit per email found.</span>
                  </div>
                </div>
              ) : (
                <p className="muted">Nobody matches. Try fewer filters.</p>
              )
            ) : null}
          </>
        )
      ) : (
        <>
          <label className="field">
            <span>Paste emails, one person per line, or a CSV with a header row</span>
            <textarea rows={6} value={pasted} maxLength={200_000} placeholder={"email, first name, last name, company\nada@brightside.co, Ada, Okafor, Brightside Studio"} onChange={(event) => setPasted(event.target.value)} />
          </label>
          <div className="tool-actions">
            <button type="button" className="button" onClick={addPasted} disabled={!pasted.trim()}><Icon name="plus" size={15} />Add to the list</button>
            <span className="muted">Only add people you&rsquo;re allowed to email: business contacts, or people who agreed to hear from you.</span>
          </div>
        </>
      )}

      {message ? <p className={message.ok ? "form-success" : "form-error"} role={message.ok ? "status" : "alert"}>{message.text}</p> : null}

      {people.length ? (
        <div className="people-list">
          <div className="found-people-head">
            <strong>{people.length} {people.length === 1 ? "person" : "people"} on the list <span className="muted">(up to {MAX_PEOPLE})</span></strong>
            <button type="button" className="text-button" onClick={onClear}>Clear the list</button>
          </div>
          <div className="table-scroll">
            <table className="data-table people-table">
              <thead><tr><th>Name</th><th>Role and company</th><th>Email</th><th><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>
                {shown.map((person) => (
                  <tr key={person.email}>
                    <td>{[person.firstName, person.lastName].filter(Boolean).join(" ") || "–"}</td>
                    <td>{[person.title, person.company].filter(Boolean).join(", ") || "–"}</td>
                    <td className="nowrap">{person.email}</td>
                    <td><button type="button" className="icon-button" aria-label={`Remove ${person.email}`} onClick={() => onRemove(person.email)}><Icon name="x" size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {people.length > 8 ? <button type="button" className="show-all" onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${people.length}`}<Icon name="chevronDown" size={15} /></button> : null}
        </div>
      ) : null}
    </div>
  );
}
