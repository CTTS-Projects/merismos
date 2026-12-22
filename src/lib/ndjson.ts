/** Newline-delimited JSON streaming: progress events now, the result at the end. */

export type StreamEvent<T> = { type: "progress"; message: string } | { type: "result"; result: T } | { type: "error"; message: string };

/** Server side: runs `work`, streaming whatever it sends; a thrown error becomes an error event. */
export function ndjsonResponse<T>(work: (send: (event: StreamEvent<T>) => void) => Promise<void>, describe: (error: unknown) => string): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: StreamEvent<T>) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // The client went away; keep working so the run is still saved.
        }
      };
      try {
        await work(send);
      } catch (error) {
        send({ type: "error", message: describe(error) });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}

/** Client side: posts JSON and yields each event as it arrives. */
export async function* postForEvents<T>(url: string, payload: unknown): AsyncGenerator<StreamEvent<T>> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  if (!response.ok || !response.body) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? `The request failed (${response.status}).`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) yield JSON.parse(line) as StreamEvent<T>;
      newline = buffer.indexOf("\n");
    }
    if (done) break;
  }
  if (buffer.trim()) yield JSON.parse(buffer) as StreamEvent<T>;
}

/** Client side: collects a stream into its result, reporting progress messages. */
export async function runStream<T>(url: string, payload: unknown, onProgress: (message: string) => void): Promise<T> {
  for await (const event of postForEvents<T>(url, payload)) {
    if (event.type === "progress") onProgress(event.message);
    else if (event.type === "result") {
      // Lets the page around it (the setup steps) catch up: a finished run can tick a step off.
      if (typeof window !== "undefined") window.dispatchEvent(new Event("merismos:run-complete"));
      return event.result;
    }
    else throw new Error(event.message);
  }
  throw new Error("The run stopped before it finished. Try again.");
}
