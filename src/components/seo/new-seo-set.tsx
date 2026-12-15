"use client";

import { useActionState, useMemo, useState } from "react";
import { createSeoSet, type NewSetState } from "@/app/actions/seo";
import { Icon } from "@/components/icon";
import { gateRows, readRows, SEO_LIMITS } from "@/lib/seo/rules";

const EXAMPLE = `industry\tavg days late\tcommon tool\tbusy month\ttypical invoice
Architects\t34\tXero\tMarch\t£4,200
Dentists\t21\tQuickBooks\tJanuary\t£900`;

/** Start a set of SEO pages: a title pattern plus the owner's own data, checked as they type. */
export function NewSeoSet({ signedIn, ready }: { signedIn: boolean; ready: boolean }) {
  const [state, action, pending] = useActionState<NewSetState, FormData>(createSeoSet, { error: null });
  const [pattern, setPattern] = useState("");
  const [table, setTable] = useState("");
  const [fileNote, setFileNote] = useState<string | null>(null);

  const check = useMemo(() => {
    if (!pattern.trim() || !table.trim()) return null;
    const read = readRows(table, pattern);
    if ("error" in read) return { error: read.error };
    const verdicts = gateRows(read.rows, pattern);
    return { rows: read.rows.length, ok: verdicts.filter((verdict) => verdict.ok).length, first: verdicts.find((verdict) => !verdict.ok) ?? null, sample: verdicts.find((verdict) => verdict.ok)?.title ?? null };
  }, [pattern, table]);

  async function readFile(file: File | undefined) {
    setFileNote(null);
    if (!file) return;
    if (file.size > SEO_LIMITS.csvBytes) return setFileNote("That file is too big. Keep it under 100 rows.");
    setTable(await file.text());
    setFileNote(`Read ${file.name}.`);
  }

  const disabled = !signedIn || !ready;
  return (
    <section className="card tool-input">
      <div className="card-header">
        <div>
          <h2>Start a set of pages</h2>
          <p>One page for each row of your own data, e.g. each industry, city or product you serve. Merismos checks every row has details of its own first, so no page is a copy with the name swapped.</p>
        </div>
      </div>
      <form action={action} className="tool-body">
        <label className="field">
          <span>Name</span>
          <input name="name" placeholder="Invoice reminders by industry" maxLength={120} required disabled={disabled} />
        </label>
        <label className="field">
          <span>Page title, with a column name in curly brackets</span>
          <input name="pattern" value={pattern} onChange={(event) => setPattern(event.target.value)} placeholder="Invoice reminders for {industry}" maxLength={SEO_LIMITS.pattern} required disabled={disabled} />
        </label>
        <label className="field">
          <span>Your data: paste from a spreadsheet, with the column names in the first row</span>
          <textarea name="table" value={table} onChange={(event) => setTable(event.target.value)} rows={8} placeholder={EXAMPLE} spellCheck={false} className="seo-table-input" required disabled={disabled} />
        </label>
        <label className="field seo-file">
          <span>Or choose a CSV file</span>
          <input type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" onChange={(event) => void readFile(event.target.files?.[0])} disabled={disabled} />
        </label>
        {fileNote ? <p className="muted seo-note">{fileNote}</p> : null}
        {check && "error" in check ? <p className="form-error" role="alert">{check.error}</p> : null}
        {check && !("error" in check) ? (
          <p className="muted seo-note" role="status">
            <strong>{check.ok} of {check.rows} rows</strong> pass the checks{check.sample ? <>, e.g. &ldquo;{check.sample}&rdquo;</> : null}.
            {check.first ? <> First problem: &ldquo;{check.first.title || check.first.key}&rdquo;: {check.first.reasons[0]}</> : null}
          </p>
        ) : null}
        {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
        {!signedIn ? <p className="muted">Sign in to make SEO pages.</p> : !ready ? <p className="form-error" role="alert">The database needs updating first: migration 0016 runs on the next deploy.</p> : null}
        <div className="tool-actions">
          <button className="button button-primary" type="submit" disabled={disabled || pending || !check || "error" in check || check.ok === 0}>
            {pending ? "Saving…" : "Save and check the rows"}
            {pending ? null : <Icon name="arrowRight" size={16} />}
          </button>
          <span className="muted">Up to {SEO_LIMITS.rows} rows. Nothing is written until you press Write.</span>
        </div>
      </form>
    </section>
  );
}
