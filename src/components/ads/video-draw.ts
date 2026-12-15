import { easeOut, fitText, frameAt, visibility, type Timeline } from "@/lib/video/rules";

/** Draws one frame of a motion-text video ad on a canvas. Browser only. */

export type Look = { background: string; text: string; accent: string; font: string };
export type EndCard = { company: string; cta: string; domain: string };

type Fitted = ReturnType<typeof fitText>;
const fits = new Map<string, Fitted>();

function fitted(ctx: CanvasRenderingContext2D, text: string, width: number, height: number, font: string, weight: number, sizes?: number[]): Fitted {
  const key = `${weight}|${font}|${width}|${height}|${sizes?.join(",") ?? ""}|${text}`;
  const cached = fits.get(key);
  if (cached) return cached;
  const result = fitText(text, { width, height }, (line, size) => {
    ctx.font = `${weight} ${size}px ${font}`;
    return ctx.measureText(line).width;
  }, sizes);
  if (fits.size > 400) fits.clear();
  fits.set(key, result);
  return result;
}

export function drawFrame(ctx: CanvasRenderingContext2D, t: number, line: Timeline, look: Look, end: EndCard) {
  const { width: w, height: h } = ctx.canvas;
  const margin = Math.round(w * 0.085);
  ctx.save();
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const frame = frameAt(line, t);
  if (frame.kind === "scene") {
    // The name, small, top left.
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = look.text;
    ctx.font = `600 ${Math.round(w * 0.036)}px ${look.font}`;
    ctx.fillText(end.company, margin, margin + w * 0.036);

    const shown = visibility(frame.local, frame.length);
    const rise = (1 - easeOut(Math.min(1, frame.local / 0.45))) * w * 0.04;
    const box = { width: w - margin * 2, height: h * (h > w * 1.4 ? 0.5 : 0.56) };
    const fit = fitted(ctx, frame.text, box.width, box.height, look.font, 700);
    const blockHeight = fit.lines.length * fit.size * fit.lineHeight;
    const top = (h - blockHeight) / 2 + rise;

    ctx.globalAlpha = shown;
    ctx.fillStyle = look.accent;
    const barWidth = Math.round(w * 0.12 * easeOut(Math.min(1, frame.local / 0.6)));
    ctx.fillRect(margin, top - fit.size * 0.62, barWidth, Math.max(8, Math.round(w * 0.011)));

    ctx.fillStyle = look.text;
    ctx.font = `700 ${fit.size}px ${look.font}`;
    fit.lines.forEach((text, index) => ctx.fillText(text, margin, top + fit.size * 0.86 + index * fit.size * fit.lineHeight));
  } else {
    const shown = Math.min(1, frame.local / 0.35);
    ctx.globalAlpha = shown;
    const name = fitted(ctx, end.company, w - margin * 2, h * 0.24, look.font, 700, [120, 104, 96, 88, 80, 72, 64, 56]);
    const nameHeight = name.lines.length * name.size * name.lineHeight;
    const ctaSize = Math.round(w * 0.05);
    const pillHeight = Math.round(ctaSize * 2.1);
    const domainSize = Math.round(w * 0.034);
    const gap = Math.round(w * 0.06);
    const total = nameHeight + gap + pillHeight + (end.domain ? gap * 0.6 + domainSize : 0);
    let y = (h - total) / 2;

    ctx.fillStyle = look.text;
    ctx.font = `700 ${name.size}px ${look.font}`;
    name.lines.forEach((text, index) => ctx.fillText(text, margin, y + name.size * 0.86 + index * name.size * name.lineHeight));
    y += nameHeight + gap;

    ctx.font = `700 ${ctaSize}px ${look.font}`;
    const pillWidth = Math.min(w - margin * 2, ctx.measureText(end.cta).width + ctaSize * 1.6);
    ctx.fillStyle = look.accent;
    roundRect(ctx, margin, y, pillWidth, pillHeight, Math.round(pillHeight * 0.18));
    ctx.fill();
    ctx.fillStyle = readableOn(look.accent);
    ctx.fillText(end.cta, margin + ctaSize * 0.8, y + pillHeight / 2 + ctaSize * 0.35, pillWidth - ctaSize * 1.6);
    y += pillHeight;

    if (end.domain) {
      ctx.globalAlpha = shown * 0.72;
      ctx.fillStyle = look.text;
      ctx.font = `600 ${domainSize}px ${look.font}`;
      ctx.fillText(end.domain, margin, y + gap * 0.6 + domainSize);
    }
  }

  // How far through the video, along the bottom.
  ctx.globalAlpha = 1;
  ctx.fillStyle = look.accent;
  ctx.fillRect(0, h - Math.max(8, Math.round(w * 0.008)), Math.round(w * Math.min(1, t / line.total)), h);
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

/** White or near-black, whichever reads better on the colour. */
function readableOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#1b1512" : "#ffffff";
}
