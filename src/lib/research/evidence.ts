import type { EvidenceItem } from "./types.ts";

/**
 * Turns uploaded review exports, transcripts and pasted notes into short,
 * numbered evidence items Claude can quote from. Pure: runs in tests and in
 * the route handler alike.
 */

export type EvidenceFile = { name: string; text: string };

export const MAX_ITEM_CHARS = 2_000;
export const MAX_TOTAL_CHARS = 240_000;
const MIN_ITEM_CHARS = 15;

/** RFC 4180-style CSV parser: quoted fields, escaped quotes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const input = text.replace(/^﻿/, "");
  const delimiter = detectDelimiter(input);

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += char;
    } else if (char === '"' && field.length === 0) quoted = true;
    else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim().length > 0));
}

function detectDelimiter(text: string): string {
  const firstLine = text.slice(0, text.indexOf("\n") === -1 ? text.length : text.indexOf("\n"));
  const counts = [",", ";", "\t"].map((delimiter) => ({ delimiter, count: firstLine.split(delimiter).length }));
  return counts.sort((a, b) => b.count - a.count)[0].delimiter;
}

const TEXT_HEADER = /review|text|comment|body|content|feedback|transcript|message|description|like|dislike|pros|cons|problem|benefit|why|what|answer|note|title|summary/i;
const SKIP_HEADER = /\b(id|url|link|date|time|email|phone|name|author|reviewer|company size|industry|country|helpful|status|source|verified)\b/i;
const RATING_HEADER = /rating|stars|score|overall/i;

/** Rows → items. Joins every long-text column ("Header: value") so G2-style exports keep likes and dislikes together. */
export function csvToItems(rows: string[][], source: string): Omit<EvidenceItem, "id">[] {
  if (rows.length < 2) return [];
  const header = rows[0].map((cell) => cell.trim());
  const body = rows.slice(1);
  const avgLength = header.map((_, column) => body.reduce((sum, row) => sum + (row[column]?.length ?? 0), 0) / body.length);
  const textColumns = header
    .map((name, column) => ({ name, column }))
    .filter(({ name, column }) => !SKIP_HEADER.test(name) && (avgLength[column] >= 40 || (TEXT_HEADER.test(name) && avgLength[column] >= 8)));
  const ratingColumn = header.findIndex((name) => RATING_HEADER.test(name));

  return body
    .map((row) => {
      const parts = textColumns
        .map(({ name, column }) => ({ name, value: clean(row[column] ?? "") }))
        .filter((part) => part.value.length > 0);
      const text = parts.length === 1 ? parts[0].value : parts.map((part) => `${part.name}: ${part.value}`).join("\n");
      const ratingValue = ratingColumn >= 0 ? Number.parseFloat((row[ratingColumn] ?? "").replace(",", ".")) : Number.NaN;
      return { source, text: text.slice(0, MAX_ITEM_CHARS), rating: Number.isFinite(ratingValue) ? ratingValue : null };
    })
    .filter((item) => item.text.length >= MIN_ITEM_CHARS);
}

/** Plain text → items: split on blank lines or "---", long passages chunked at sentence boundaries. */
export function textToItems(text: string, source: string): Omit<EvidenceItem, "id">[] {
  const blocks = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*(?:-{3,}|\*{3,}|_{3,})?\s*\n/)
    .map(clean)
    .filter((block) => block.length >= MIN_ITEM_CHARS);
  const items: Omit<EvidenceItem, "id">[] = [];
  for (const block of blocks) {
    for (const part of chunkText(block, MAX_ITEM_CHARS)) items.push({ source, text: part, rating: null });
  }
  return items;
}

/** Builds numbered items from every file; samples evenly when the total is too large to read at once. */
export function buildEvidence(files: EvidenceFile[]): { items: EvidenceItem[]; total: number; sources: { name: string; items: number }[] } {
  const raw: Omit<EvidenceItem, "id">[] = [];
  const sources: { name: string; items: number }[] = [];
  for (const file of files) {
    const isCsv = /\.(csv|tsv)$/i.test(file.name) || looksLikeCsv(file.text);
    const items = isCsv ? csvToItems(parseCsv(file.text), file.name) : textToItems(file.text, file.name);
    sources.push({ name: file.name, items: items.length });
    raw.push(...items);
  }

  const total = raw.length;
  const totalChars = raw.reduce((sum, item) => sum + item.text.length, 0);
  let chosen = raw;
  if (totalChars > MAX_TOTAL_CHARS) {
    const stride = totalChars / MAX_TOTAL_CHARS;
    chosen = raw.filter((_, index) => Math.floor(index % stride) === 0);
    let chars = chosen.reduce((sum, item) => sum + item.text.length, 0);
    while (chars > MAX_TOTAL_CHARS && chosen.length > 1) chars -= chosen.pop()!.text.length;
  }
  return { items: chosen.map((item, index) => ({ ...item, id: `E${index + 1}` })), total, sources };
}

function looksLikeCsv(text: string): boolean {
  const lines = text.split("\n", 5);
  if (lines.length < 3) return false;
  const commas = lines.map((line) => line.split(",").length);
  return commas[0] >= 3 && commas.slice(1, 3).every((count) => count >= commas[0] - 1);
}

function clean(text: string): string {
  return text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function chunkText(text: string, size: number): string[] {
  if (text.length <= size) return [text];
  const sentences = text.match(/[^.!?\n]+[.!?]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if ((current + sentence).length > size && current) {
      chunks.push(current.trim());
      current = "";
    }
    current += sentence.length > size ? sentence.slice(0, size) : sentence;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}
