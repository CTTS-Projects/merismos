import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * Encrypts connector tokens before they're stored (AES-256-GCM). The key is
 * CONNECTOR_ENCRYPTION_KEY: 32 random bytes, base64. Generate one with
 * `openssl rand -base64 32`. Losing or changing it means reconnecting.
 */

export class CryptoKeyError extends Error {}

function key(): Buffer {
  const raw = process.env.CONNECTOR_ENCRYPTION_KEY?.trim();
  if (!raw) throw new CryptoKeyError("Add CONNECTOR_ENCRYPTION_KEY to .env.local (run: openssl rand -base64 32).");
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length !== 32) throw new CryptoKeyError("CONNECTOR_ENCRYPTION_KEY must be 32 bytes, base64 (run: openssl rand -base64 32).");
  return bytes;
}

export function hasEncryptionKey(): boolean {
  try {
    key();
    return true;
  } catch {
    return false;
  }
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(".");
}

export function decrypt(sealed: string): string {
  const [version, iv, tag, body] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !body) throw new CryptoKeyError("This saved connection can't be read. Reconnect it.");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
  } catch (error) {
    if (error instanceof CryptoKeyError) throw error;
    throw new CryptoKeyError("This saved connection can't be read (the encryption key changed?). Reconnect it.");
  }
}

/** HMAC-SHA256 as hex, e.g. Meta's appsecret_proof. */
export function hmacHex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message).digest("hex");
}
