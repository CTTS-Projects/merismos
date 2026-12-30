import sharp from "sharp";

const MAX_ICON_BYTES = 128 * 1024;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function readWebsiteAvatar(response: Response): Promise<ArrayBuffer | null> {
  // Google can return a generic icon body. A real icon has a source URL.
  const source = response.headers.get("content-location");
  const type = response.headers.get("content-type")?.split(";")[0] ?? "";
  if (!response.ok || !source || !/^https?:\/\//i.test(source) || !IMAGE_TYPES.has(type) || !response.body) {
    await response.body?.cancel();
    return null;
  }

  const chunks: Uint8Array[] = [];
  const reader = response.body.getReader();
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_ICON_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const { data, info: { width, height } } = await sharp(Buffer.concat(chunks), { limitInputPixels: 512 * 512 })
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const corners = [0, width - 1, (height - 1) * width, width * height - 1];
  const transparent = corners.every((pixel) => data[pixel * 4 + 3] < 24);
  const isWhite = (index: number) => data[index] >= 242 && data[index + 1] >= 242 && data[index + 2] >= 242;
  const white = corners.every((pixel) => data[pixel * 4 + 3] >= 242 && isWhite(pixel * 4));
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      if (data[index + 3] < 24 || (white && isWhite(index))) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) return null;

  const image = sharp(data, { raw: { width, height, channels: 4 } });
  if (white || transparent) image.extract({ left, top, width: right - left + 1, height: bottom - top + 1 });
  const png = await image.resize(64, 64, { fit: "contain", background: "transparent" }).png().toBuffer();
  return new Uint8Array(png).buffer;
}
