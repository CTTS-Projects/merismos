/**
 * Motion-text video ads: the script's shape, its timing, and fitting words on
 * screen. Pure, so tested; the browser draws and records the frames.
 */

export type VideoFormat = "9:16" | "4:5" | "1:1";

export const FORMATS: Record<VideoFormat, { width: number; height: number; label: string }> = {
  "9:16": { width: 1080, height: 1920, label: "Stories, Reels and TikTok (9:16)" },
  "4:5": { width: 1080, height: 1350, label: "Feed (4:5)" },
  "1:1": { width: 1080, height: 1080, label: "Square (1:1)" },
};

export const VIDEO_LIMITS = {
  minScenes: 3,
  maxScenes: 6,
  sceneText: 80,
  minSeconds: 1.5,
  maxSeconds: 5,
  voiceover: 600,
  cta: 32,
  angle: 60,
  /** The closing card with the name and the call to action. */
  endSeconds: 2.5,
  maxTotal: 45,
};

export type VideoScene = { text: string; seconds: number };
export type VideoScript = { id: string; angle: string; scenes: VideoScene[]; voiceover: string; cta: string; facts: string[] };

const squash = (text: unknown) => (typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "");

/** Cuts at a word boundary, without a trailing comma or dash. */
export function cutWords(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.5 ? cut.slice(0, space) : text.slice(0, max)).replace(/[\s,;:–—-]+$/, "");
}

/** Keeps whole sentences up to `max` characters, else cuts at a word. */
function cutSentences(text: string, max: number): string {
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [];
  let kept = "";
  for (const sentence of sentences) {
    if ((kept + sentence).trim().length > max) break;
    kept += sentence;
  }
  return kept.trim() || cutWords(text, max);
}

/** A script the AI or the owner wrote, made safe to draw. Returns a reason when it can't be used. */
export function cleanScript(raw: { angle?: unknown; scenes?: unknown; voiceover?: unknown; cta?: unknown; facts?: unknown }, id: string): VideoScript | string {
  const scenes = (Array.isArray(raw.scenes) ? raw.scenes : [])
    .map((scene: { text?: unknown; seconds?: unknown }) => ({
      text: cutWords(squash(scene?.text), VIDEO_LIMITS.sceneText),
      seconds: Math.min(VIDEO_LIMITS.maxSeconds, Math.max(VIDEO_LIMITS.minSeconds, Number.isFinite(Number(scene?.seconds)) ? Math.round(Number(scene.seconds) * 10) / 10 : 2.5)),
    }))
    .filter((scene) => scene.text.length > 0)
    .slice(0, VIDEO_LIMITS.maxScenes);
  if (scenes.length < VIDEO_LIMITS.minScenes) return `A video needs at least ${VIDEO_LIMITS.minScenes} scenes with words.`;
  const cta = cutWords(squash(raw.cta), VIDEO_LIMITS.cta);
  if (!cta) return "Add the words for the last card, e.g. “Book a call”.";
  return {
    id,
    angle: cutWords(squash(raw.angle), VIDEO_LIMITS.angle) || "Video",
    scenes,
    voiceover: cutSentences(squash(raw.voiceover), VIDEO_LIMITS.voiceover),
    cta,
    facts: (Array.isArray(raw.facts) ? raw.facts : []).map(squash).filter(Boolean).slice(0, 8),
  };
}

/** About how long a voice takes to say this, at a calm 150 words a minute. */
export function speechSeconds(text: string): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return Math.round((words / 2.5) * 10) / 10;
}

export type Timeline = { scenes: { text: string; start: number; end: number }[]; endStart: number; total: number };

/**
 * When each scene shows. With a voiceover longer than the scenes, they are
 * stretched evenly so the voice finishes before the closing card.
 */
export function timeline(scenes: VideoScene[], voiceSeconds: number | null = null): Timeline {
  const base = scenes.reduce((sum, scene) => sum + scene.seconds, 0);
  const room = VIDEO_LIMITS.maxTotal - VIDEO_LIMITS.endSeconds;
  const wanted = voiceSeconds && voiceSeconds + 0.4 > base ? voiceSeconds + 0.4 : base;
  const scale = base > 0 ? Math.min(wanted, room) / base : 1;
  let at = 0;
  const timed = scenes.map((scene) => {
    const start = at;
    at = Math.round((at + scene.seconds * scale) * 1000) / 1000;
    return { text: scene.text, start, end: at };
  });
  return { scenes: timed, endStart: at, total: Math.round((at + VIDEO_LIMITS.endSeconds) * 1000) / 1000 };
}

export type Frame = { kind: "scene"; index: number; text: string; local: number; length: number } | { kind: "end"; local: number; length: number };

/** What is on screen at time `t` (seconds). */
export function frameAt(line: Timeline, t: number): Frame {
  const time = Math.max(0, t);
  if (time >= line.endStart) return { kind: "end", local: Math.min(time, line.total) - line.endStart, length: line.total - line.endStart };
  const index = Math.max(0, line.scenes.findIndex((scene) => time < scene.end));
  const scene = line.scenes[index];
  return { kind: "scene", index, text: scene.text, local: time - scene.start, length: scene.end - scene.start };
}

/** How visible a scene is: fades and rises in, fades out at the end. 0 to 1. */
export function visibility(local: number, length: number, fadeIn = 0.35, fadeOut = 0.25): number {
  const enter = Math.min(1, Math.max(0, local / fadeIn));
  const exit = Math.min(1, Math.max(0, (length - local) / fadeOut));
  return Math.min(enter, exit);
}

export const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/** Breaks text into lines no wider than `maxWidth`. A single word wider than that gets its own line. */
export function wrapLines(text: string, maxWidth: number, measure: (line: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** The largest font size (from `sizes`, biggest first) at which the text fits the box. */
export function fitText(
  text: string,
  box: { width: number; height: number },
  measureAt: (line: string, size: number) => number,
  sizes: number[] = [132, 120, 108, 96, 88, 80, 72, 64, 56, 48],
  lineHeight = 1.12,
): { size: number; lines: string[]; lineHeight: number } {
  for (const size of sizes) {
    const lines = wrapLines(text, box.width, (line) => measureAt(line, size));
    const fits = lines.length * size * lineHeight <= box.height && lines.every((line) => measureAt(line, size) <= box.width);
    if (fits) return { size, lines, lineHeight };
  }
  const size = sizes[sizes.length - 1];
  return { size, lines: wrapLines(text, box.width, (line) => measureAt(line, size)), lineHeight };
}

const RECORDING_TYPES: { mime: string; ext: "mp4" | "webm" }[] = [
  { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
  { mime: "video/mp4;codecs=avc1,mp4a.40.2", ext: "mp4" },
  { mime: "video/mp4", ext: "mp4" },
  { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
  { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
  { mime: "video/webm", ext: "webm" },
];

/** The best file type this browser can record: MP4 when it can (ad platforms prefer it), else WebM. */
export function pickRecordingType(isSupported: (mime: string) => boolean): { mime: string; ext: "mp4" | "webm" } | null {
  return RECORDING_TYPES.find((type) => isSupported(type.mime)) ?? null;
}

/** A download name like "sample-co-get-paid-on-time-9x16.mp4". */
export function videoFileName(company: string, angle: string, format: VideoFormat, ext: string): string {
  const slug = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return [slug(company), slug(angle), format.replace(":", "x")].filter(Boolean).join("-") + `.${ext}`;
}

/** A colour from a colour picker, or the fallback. */
export function cleanColour(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
}

/** Relative luminance, to keep text readable on the chosen background (WCAG formula). */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}
