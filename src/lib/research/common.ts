/** Small helpers shared by the research tools. */

/** Errors whose message is safe to show the person. The AI layer throws the same class. */
export { AiError as ResearchError, addUsage } from "@/lib/ai";

export function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
