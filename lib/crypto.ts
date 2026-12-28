import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const VERSION_PREFIX = "v1";
const KEY_LENGTH_BYTES = 32;

export function parseEncryptionKey(rawKey: string): Buffer {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    throw new Error("OAUTH_ENCRYPTION_KEY must not be empty.");
  }

  let keyBuffer: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    keyBuffer = Buffer.from(trimmed, "hex");
  } else {
    keyBuffer = Buffer.from(trimmed, "base64");
  }

  if (keyBuffer.length !== KEY_LENGTH_BYTES) {
    throw new Error(
      `OAUTH_ENCRYPTION_KEY must decode to exactly ${KEY_LENGTH_BYTES} bytes (64 hex chars or 32-byte base64).`
    );
  }

  return keyBuffer;
}

// shortcut: deterministic 32-byte key only for zero-config local dev when OAUTH_ENCRYPTION_KEY is unset; set OAUTH_ENCRYPTION_KEY in production.
const LOCAL_DEV_OAUTH_KEY =
  "6272616e646f70732d6c6f63616c2d6465762d6f617574682d6b65792d333262";

function getKeyFromEnv(overrideKey?: string): Buffer {
  const raw = overrideKey ?? process.env.OAUTH_ENCRYPTION_KEY?.trim();
  if (!raw) {
    const hasExternalDb =
      Boolean(process.env.DATABASE_URL?.trim()) &&
      !process.env.DATABASE_URL!.includes("ep-xxx");
    if (
      process.env.VERCEL === "1" ||
      (process.env.NODE_ENV === "production" && hasExternalDb)
    ) {
      throw new Error("OAUTH_ENCRYPTION_KEY is not configured.");
    }
    return parseEncryptionKey(LOCAL_DEV_OAUTH_KEY);
  }
  return parseEncryptionKey(raw);
}

/**
 * Encrypts a plaintext OAuth token using AES-256-GCM.
 * Output format: `v1:<iv_base64>:<tag_base64>:<ciphertext_base64>`
 */
export function encryptToken(plaintext: string, overrideKey?: string): string {
  if (!plaintext) {
    throw new Error("Cannot encrypt an empty token.");
  }

  const key = getKeyFromEnv(overrideKey);
  const iv = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    VERSION_PREFIX,
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

/**
 * Decrypts a token produced by `encryptToken`. Fails closed if the format,
 * key, or authentication tag is invalid.
 */
export function decryptToken(payload: string, overrideKey?: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error("Invalid encrypted token format.");
  }

  const [, ivB64, tagB64, ciphertextB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(ciphertextB64, "base64");

  if (iv.length !== IV_LENGTH_BYTES) {
    throw new Error("Invalid encrypted token IV length.");
  }
  if (tag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new Error("Invalid encrypted token authentication tag length.");
  }

  const key = getKeyFromEnv(overrideKey);
  const decipher = createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

