import assert from "node:assert/strict";
import { test } from "node:test";
import * as z from "zod/v4";
import { addUsage } from "./core.ts";
import { finalResponse, grokErrorMessage, readGrokResponse, strictJsonSchema } from "./grok-format.ts";

test("grok: schemas go out strict, without the $schema header", () => {
  const schema = strictJsonSchema(z.object({ name: z.string().describe("The name"), tags: z.array(z.object({ label: z.enum(["a", "b"]) })) }));
  assert.equal(schema.$schema, undefined);
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, ["name", "tags"]);
  const item = (schema.properties as Record<string, { items: Record<string, unknown> }>).tags.items;
  assert.equal(item.additionalProperties, false);
});

test("grok: reads text, citations, searches and the reported cost", () => {
  const out = readGrokResponse({
    model: "grok-4.7",
    status: "completed",
    output: [
      { type: "web_search_call" },
      { type: "web_search_call" },
      {
        type: "message",
        content: [
          { type: "output_text", text: "Try Basecamp.", annotations: [{ type: "url_citation", url: "https://www.basecamp.com/" }] },
          { type: "output_text", text: "Or Asana." },
        ],
      },
    ],
    usage: { input_tokens: 1200, output_tokens: 300, cost_in_usd_ticks: 52_000_000 },
  });
  assert.equal(out.text, "Try Basecamp.\nOr Asana.");
  assert.deepEqual(out.citations, [{ url: "https://www.basecamp.com/", title: "basecamp.com" }]);
  assert.equal(out.searches, 2);
  assert.equal(out.costUsd, 0.0052);
  assert.equal(out.incomplete, null);

  const cut = readGrokResponse({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [], usage: { input_tokens: 1_000_000, output_tokens: 0 } });
  assert.equal(cut.incomplete, "max_output_tokens");
  assert.equal(cut.costUsd, 2, "falls back to token prices when xAI reports no cost");
  assert.equal(readGrokResponse({ output: [{ type: "message", content: [{ type: "refusal", refusal: "No." }] }] }).refusal, "No.");
});

test("grok: errors become sentences a person can act on", () => {
  assert.match(grokErrorMessage(403, '{"code":"x","error":"Your team has no credits. Purchase credits to continue."}', "grok-4.7"), /out of credit/);
  assert.match(grokErrorMessage(400, '{"error":"Incorrect API key provided"}', "grok-4.7"), /rejected the API key/);
  assert.match(grokErrorMessage(404, "", "grok-9"), /doesn't recognise the model "grok-9"/);
  assert.match(grokErrorMessage(400, '{"error":"Invalid schema: bad"}', "grok-4.7"), /^Grok couldn't process the request: Invalid schema: bad$/);
  assert.equal(addUsage(undefined, { model: "m", inputTokens: 1, outputTokens: 2, searches: 0, costUsd: 0.1 }).costUsd, 0.1);
});

test("grok: takes the finished response from the end of the stream", () => {
  const done = { model: "grok-4.7", status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: '{"ok":true}' }] }] };
  const stream = [
    `event: response.created\ndata: ${JSON.stringify({ type: "response.created", response: { status: "in_progress", output: [] } })}`,
    `event: response.output_text.delta\ndata: ${JSON.stringify({ type: "response.output_text.delta", delta: '{"ok"' })}`,
    `event: response.completed\ndata: ${JSON.stringify({ type: "response.completed", response: done })}`,
    "data: [DONE]",
    "",
  ].join("\n\n");
  const result = finalResponse(stream);
  assert.ok("response" in result);
  assert.equal(readGrokResponse(result.response).text, '{"ok":true}');
  assert.deepEqual(finalResponse(`data: ${JSON.stringify({ type: "response.failed", response: { error: { message: "Overloaded" } } })}\n\n`), { error: "Overloaded" });
  assert.ok("error" in finalResponse(`data: ${JSON.stringify({ type: "response.created", response: {} })}\n\n`), "a stream that stops early is an error");
});
